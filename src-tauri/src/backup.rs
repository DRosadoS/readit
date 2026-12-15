//! Backups: a single `.readitbackup` file (a zip) with the library data (`data.json`, which the
//! interface builds from the database) plus the books and covers.
//!
//! Books and covers are stored under the same relative paths the database uses
//! (`library/<hash>.<ext>`, `covers/<id>.jpg`). Restoring only writes files that don't exist yet,
//! so it never overwrites anything.

use crate::files::{app_data, library_file, split_library_path};
use serde::Serialize;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use tauri::ipc::Channel;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const DATA_ENTRY: &str = "data.json";
const EXTENSION: &str = "readitbackup";
/// `data.json` holds text only; anything bigger than this is not a ReadIt backup.
const MAX_DATA: u64 = 256 << 20;

#[derive(Clone, Serialize)]
pub struct BackupProgress {
    done: u64,
    total: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedBackup {
    path: String,
    files: u32,
    bytes: u64,
    /// Books or covers that were in the database but missing on disk.
    skipped: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedBackup {
    path: String,
    data: String,
    files: u32,
    bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoredFiles {
    /// App data directory the files were restored into.
    dir: String,
    restored: u32,
    existing: u32,
}

fn invalid(_: impl std::fmt::Display) -> String {
    "ERR:invalid_backup".into()
}

fn part_path(dest: &Path) -> PathBuf {
    let mut name = dest.file_name().unwrap_or_default().to_os_string();
    name.push(".part");
    dest.with_file_name(name)
}

fn copy_with_progress(
    reader: &mut impl Read,
    writer: &mut impl Write,
    done: &mut u64,
    total: u64,
    progress: &mut dyn FnMut(u64, u64),
) -> io::Result<()> {
    let mut buf = vec![0u8; 1 << 20];
    let mut reported = *done;
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        writer.write_all(&buf[..n])?;
        *done += n as u64;
        if *done - reported >= 4 << 20 {
            reported = *done;
            progress(*done, total);
        }
    }
    progress(*done, total);
    Ok(())
}

struct BackupSource {
    path: PathBuf,
    name: String,
}

struct Written {
    files: u32,
    bytes: u64,
}

fn write_zip(
    tmp: &Path,
    data: &str,
    sources: &[BackupSource],
    progress: &mut dyn FnMut(u64, u64),
) -> Result<Written, String> {
    let file = File::create(tmp).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(BufWriter::new(file));
    let total: u64 = sources
        .iter()
        .map(|s| fs::metadata(&s.path).map(|m| m.len()).unwrap_or(0))
        .sum();

    zip.start_file(
        DATA_ENTRY,
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
    )
    .map_err(|e| e.to_string())?;
    zip.write_all(data.as_bytes()).map_err(|e| e.to_string())?;

    // Books and covers are already compressed: store them as they are (fast, and exact)
    let stored = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Stored)
        .large_file(true);
    let (mut done, mut files) = (0u64, 0u32);
    let mut seen = HashSet::new();
    for source in sources {
        if !seen.insert(source.name.as_str()) {
            continue;
        }
        let mut input = File::open(&source.path).map_err(|e| e.to_string())?;
        zip.start_file(source.name.as_str(), stored).map_err(|e| e.to_string())?;
        copy_with_progress(&mut input, &mut zip, &mut done, total, progress).map_err(|e| e.to_string())?;
        files += 1;
    }
    let mut out = zip.finish().map_err(|e| e.to_string())?;
    out.flush().map_err(|e| e.to_string())?;
    Ok(Written { files, bytes: done })
}

/// Writes the backup next to its final name and moves it into place when complete,
/// so an interrupted backup never replaces a good one.
fn write_backup(
    dest: &Path,
    data: &str,
    sources: &[BackupSource],
    progress: &mut dyn FnMut(u64, u64),
) -> Result<Written, String> {
    let tmp = part_path(dest);
    match write_zip(&tmp, data, sources, progress) {
        Ok(written) => {
            fs::rename(&tmp, dest).map_err(|e| e.to_string())?;
            Ok(written)
        }
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            Err(e)
        }
    }
}

struct Opened {
    data: String,
    files: u32,
    bytes: u64,
}

fn read_backup(path: &Path) -> Result<Opened, String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    let mut zip = ZipArchive::new(file).map_err(invalid)?;
    let (mut files, mut bytes) = (0u32, 0u64);
    for i in 0..zip.len() {
        let entry = zip.by_index_raw(i).map_err(invalid)?;
        if entry.is_file() && split_library_path(&entry.name().map_err(invalid)?).is_some() {
            files += 1;
            bytes += entry.size();
        }
    }
    let entry = zip.by_name(DATA_ENTRY).map_err(invalid)?;
    if entry.size() > MAX_DATA {
        return Err(invalid(""));
    }
    let mut data = String::new();
    entry.take(MAX_DATA).read_to_string(&mut data).map_err(invalid)?;
    Ok(Opened { data, files, bytes })
}

struct Extracted {
    restored: u32,
    existing: u32,
}

/// Extracts books and covers into `root`, skipping the ones that are already there.
fn extract_backup(zip_path: &Path, root: &Path, progress: &mut dyn FnMut(u64, u64)) -> Result<Extracted, String> {
    let file = File::open(zip_path).map_err(|e| e.to_string())?;
    let mut zip = ZipArchive::new(file).map_err(invalid)?;
    let mut entries = Vec::new();
    for i in 0..zip.len() {
        let entry = zip.by_index_raw(i).map_err(invalid)?;
        if !entry.is_file() {
            continue;
        }
        let name = entry.name().map_err(invalid)?;
        if let Some((dir, file)) = split_library_path(&name) {
            entries.push((i, dir.to_string(), file.to_string(), entry.size()));
        }
    }
    let total: u64 = entries.iter().map(|e| e.3).sum();
    let (mut done, mut restored, mut existing) = (0u64, 0u32, 0u32);
    for (index, dir, file, size) in entries {
        let dest = root.join(&dir).join(&file);
        if dest.exists() {
            existing += 1;
            done += size;
            progress(done, total);
            continue;
        }
        fs::create_dir_all(root.join(&dir)).map_err(|e| e.to_string())?;
        let tmp = part_path(&dest);
        let mut entry = zip.by_index(index).map_err(invalid)?;
        let mut out = File::create(&tmp).map_err(|e| e.to_string())?;
        let copied = copy_with_progress(&mut entry, &mut out, &mut done, total, progress).and_then(|_| out.flush());
        drop(out);
        if let Err(e) = copied {
            let _ = fs::remove_file(&tmp);
            // A failed read means a damaged archive; a failed write is a real I/O error
            return Err(if e.kind() == io::ErrorKind::InvalidData { invalid(e) } else { e.to_string() });
        }
        fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
        restored += 1;
    }
    Ok(Extracted { restored, existing })
}

fn report(channel: Channel<BackupProgress>) -> impl FnMut(u64, u64) {
    move |done, total| {
        let _ = channel.send(BackupProgress { done, total });
    }
}

/// Asks where to save the backup and writes it. `data` is the `data.json` the interface built;
/// `files` are the books and covers, as the relative paths the database stores.
/// Returns `None` if the dialog is cancelled.
#[tauri::command]
pub async fn create_backup(
    app: AppHandle,
    data: String,
    files: Vec<String>,
    default_name: String,
    on_progress: Channel<BackupProgress>,
) -> Result<Option<SavedBackup>, String> {
    let root = app_data(&app)?;
    let mut sources = Vec::new();
    let mut skipped = 0;
    for name in files {
        let path = library_file(&root, &name)?;
        // A file that is no longer on disk can't be saved: the backup still carries its data
        if path.is_file() {
            sources.push(BackupSource { path, name });
        } else {
            skipped += 1;
        }
    }

    let picked = app
        .dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter("ReadIt backup", &[EXTENSION])
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(None) };
    let mut dest = picked.into_path().map_err(|e| e.to_string())?;
    if dest.extension().is_none() {
        dest.set_extension(EXTENSION);
    }

    let target = dest.clone();
    let written = tauri::async_runtime::spawn_blocking(move || {
        write_backup(&target, &data, &sources, &mut report(on_progress))
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(Some(SavedBackup {
        path: dest.to_string_lossy().into_owned(),
        files: written.files,
        bytes: written.bytes,
        skipped,
    }))
}

/// Asks for a backup file and reads its `data.json`. Returns `None` if the dialog is cancelled.
#[tauri::command]
pub async fn open_backup(app: AppHandle) -> Result<Option<OpenedBackup>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("ReadIt backup", &[EXTENSION])
        .blocking_pick_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let location = path.clone();
    let opened = tauri::async_runtime::spawn_blocking(move || read_backup(&location))
        .await
        .map_err(|e| e.to_string())??;
    Ok(Some(OpenedBackup {
        path: path.to_string_lossy().into_owned(),
        data: opened.data,
        files: opened.files,
        bytes: opened.bytes,
    }))
}

/// Restores the books and covers of a backup that `open_backup` returned.
/// Files that already exist are left alone.
#[tauri::command]
pub async fn restore_backup_files(
    app: AppHandle,
    path: String,
    on_progress: Channel<BackupProgress>,
) -> Result<RestoredFiles, String> {
    let root = app_data(&app)?;
    let dir = root.to_string_lossy().into_owned();
    let extracted = tauri::async_runtime::spawn_blocking(move || {
        extract_backup(Path::new(&path), &root, &mut report(on_progress))
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(RestoredFiles { dir, restored: extracted.restored, existing: extracted.existing })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(tag: &str) -> PathBuf {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("readit-test-{tag}-{}-{nanos}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn put(root: &Path, name: &str, bytes: &[u8]) -> PathBuf {
        let path = root.join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn round_trip_restores_books_without_overwriting() {
        let source = temp_dir("src");
        let book = put(&source, "library/abc.epub", &vec![7u8; 3 << 20]);
        let cover = put(&source, "covers/x1.jpg", b"jpeg");
        let backup = source.join("lib.readitbackup");
        let sources = vec![
            BackupSource { path: book, name: "library/abc.epub".into() },
            BackupSource { path: cover, name: "covers/x1.jpg".into() },
        ];
        let mut reports = 0;
        let written = write_backup(&backup, "{\"format\":1}", &sources, &mut |_, _| reports += 1).unwrap();
        assert_eq!((written.files, written.bytes), (2, (3 << 20) + 4));
        assert!(reports > 0);
        assert!(!part_path(&backup).exists());

        let opened = read_backup(&backup).unwrap();
        assert_eq!((opened.data.as_str(), opened.files, opened.bytes), ("{\"format\":1}", 2, (3 << 20) + 4));

        let target = temp_dir("dst");
        put(&target, "covers/x1.jpg", b"local cover");
        let extracted = extract_backup(&backup, &target, &mut |_, _| {}).unwrap();
        assert_eq!((extracted.restored, extracted.existing), (1, 1));
        assert_eq!(fs::read(target.join("library/abc.epub")).unwrap(), vec![7u8; 3 << 20]);
        assert_eq!(fs::read(target.join("covers/x1.jpg")).unwrap(), b"local cover");

        let again = extract_backup(&backup, &target, &mut |_, _| {}).unwrap();
        assert_eq!((again.restored, again.existing), (0, 2));
        assert!(!target.join("library/abc.epub.part").exists());
        fs::remove_dir_all(source).unwrap();
        fs::remove_dir_all(target).unwrap();
    }

    #[test]
    fn restoring_ignores_entries_that_escape_the_library() {
        let dir = temp_dir("evil");
        let backup = dir.join("evil.readitbackup");
        let mut zip = ZipWriter::new(File::create(&backup).unwrap());
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        for name in ["data.json", "../escaped.txt", "library/../escaped2.txt", "library/ok.epub"] {
            // The writer may refuse a name like that: then the archive simply lacks it
            if zip.start_file(name, options).is_ok() {
                zip.write_all(b"x").unwrap();
            }
        }
        zip.finish().unwrap();

        let root = dir.join("root");
        let extracted = extract_backup(&backup, &root, &mut |_, _| {}).unwrap();
        assert_eq!(extracted.restored, 1);
        assert!(root.join("library/ok.epub").exists());
        assert!(!dir.join("escaped.txt").exists());
        assert!(!dir.join("escaped2.txt").exists());
        assert!(!root.join("escaped2.txt").exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn rejects_files_that_are_not_backups() {
        let dir = temp_dir("bad");
        let text = put(&dir, "notes.readitbackup", b"just text");
        assert_eq!(read_backup(&text).err().as_deref(), Some("ERR:invalid_backup"));

        let empty_zip = dir.join("empty.readitbackup");
        ZipWriter::new(File::create(&empty_zip).unwrap()).finish().unwrap();
        assert_eq!(read_backup(&empty_zip).err().as_deref(), Some("ERR:invalid_backup"));
        fs::remove_dir_all(dir).unwrap();
    }
}
