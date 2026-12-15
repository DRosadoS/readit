//! Operaciones de archivos de la biblioteca: importar (copia + hash), portadas,
//! borrado y exportación. Se hacen en Rust para no tener que abrir el scope del
//! plugin fs a rutas arbitrarias del usuario.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

/// Extensiones que foliate-js sabe abrir (en minúsculas, sin punto).
const SUPPORTED: &[&str] = &["epub", "mobi", "azw3", "azw", "fb2", "fbz", "cbz"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedFile {
    hash: String,
    /// Relative to the app data directory: `library/<hash>.<format>`.
    path: String,
    format: String,
    file_name: String,
}

/// Devuelve el formato normalizado a partir del nombre del archivo.
pub fn detect_format(file_name: &str) -> Option<&'static str> {
    let lower = file_name.to_lowercase();
    if lower.ends_with(".fb2.zip") {
        return Some("fbz");
    }
    let ext = Path::new(&lower).extension()?.to_str()?;
    SUPPORTED.iter().copied().find(|s| *s == ext)
}

pub(crate) fn app_data(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn data_subdir(app: &AppHandle, sub: &str) -> Result<PathBuf, String> {
    let dir = app_data(app)?.join(sub);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

pub(crate) fn library_dir(app: &AppHandle) -> Result<PathBuf, String> {
    data_subdir(app, "library")
}

/// Folders of the app data directory that hold the user's files.
pub(crate) const LIBRARY_DIRS: [&str; 2] = ["library", "covers"];

/// Splits `library/<file>` or `covers/<file>` into its two parts. These relative paths are what the
/// database stores (the app data directory differs between computers). Anything else is refused:
/// `..`, absolute paths, nested folders, hidden files…
pub(crate) fn split_library_path(rel: &str) -> Option<(&str, &str)> {
    let (dir, file) = rel.split_once('/')?;
    let valid_file = !file.is_empty()
        && !file.starts_with('.')
        && !file.ends_with(".part")
        && file
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'));
    (LIBRARY_DIRS.contains(&dir) && valid_file).then_some((dir, file))
}

/// Absolute location of a library file from its relative path.
pub(crate) fn library_file(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let (dir, file) = split_library_path(rel).ok_or_else(|| format!("ERR:outside_library:{rel}"))?;
    Ok(root.join(dir).join(file))
}

/// Mueve a la biblioteca un libro ya descargado en `tmp` (ver net::download_book).
pub(crate) fn store_downloaded(
    app: &AppHandle,
    tmp: &Path,
    hash: String,
    format: &str,
    file_name: String,
) -> Result<ImportedFile, String> {
    let result = store(app, hash, format, file_name, |dest| fs::rename(tmp, dest));
    // Si ya estaba (mismo hash) o falló, el temporal sobra
    let _ = fs::remove_file(tmp);
    result
}

fn hash_file(path: &Path) -> std::io::Result<String> {
    let mut reader = BufReader::with_capacity(1 << 20, fs::File::open(path)?);
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

/// Guarda el libro como `library/{hash}.{formato}` (escritura atómica vía .part).
/// Si ya existe un archivo con ese hash no se vuelve a escribir.
fn store(
    app: &AppHandle,
    hash: String,
    format: &str,
    file_name: String,
    write: impl FnOnce(&Path) -> std::io::Result<()>,
) -> Result<ImportedFile, String> {
    let dest = data_subdir(app, "library")?.join(format!("{hash}.{format}"));
    if !dest.exists() {
        let tmp = dest.with_extension("part");
        write(&tmp).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    }
    Ok(ImportedFile {
        path: format!("library/{hash}.{format}"),
        hash,
        format: format.into(),
        file_name,
    })
}

fn header(request: &Request<'_>, name: &str) -> Result<String, String> {
    let raw = request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| format!("ERR:missing_header:{name}"))?;
    urlencoding::decode(raw)
        .map(|s| s.into_owned())
        .map_err(|e| e.to_string())
}

fn raw_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(data) => Ok(data),
        _ => Err("ERR:expected_binary".into()),
    }
}

/// Importa un libro a partir de una ruta del disco (diálogo de abrir o "Abrir con").
#[tauri::command]
pub async fn import_book(app: AppHandle, path: String) -> Result<ImportedFile, String> {
    let src = PathBuf::from(&path);
    let file_name = src
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or("ERR:invalid_path")?;
    let format =
        detect_format(&file_name).ok_or_else(|| format!("ERR:unsupported_format:{file_name}"))?;
    let hash = {
        let src = src.clone();
        tauri::async_runtime::spawn_blocking(move || hash_file(&src))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())?
    };
    store(&app, hash, format, file_name, |dest| {
        fs::copy(&src, dest).map(|_| ())
    })
}

/// Importa un libro a partir de sus bytes (arrastrar y soltar desde el Explorador).
/// Cabecera `x-file-name`: nombre original codificado con encodeURIComponent.
#[tauri::command]
pub async fn import_book_bytes(
    app: AppHandle,
    request: Request<'_>,
) -> Result<ImportedFile, String> {
    let data = raw_body(&request)?;
    let file_name = header(&request, "x-file-name")?;
    let format =
        detect_format(&file_name).ok_or_else(|| format!("ERR:unsupported_format:{file_name}"))?;
    let hash = hex::encode(Sha256::digest(data));
    store(&app, hash, format, file_name, |dest| fs::write(dest, data))
}

/// Guarda la portada (JPEG ya redimensionado en el frontend) como `covers/{id}.jpg`
/// y devuelve esa ruta relativa.
#[tauri::command]
pub async fn save_cover(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let data = raw_body(&request)?;
    let id = header(&request, "x-book-id")?;
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("ERR:invalid_book_id".into());
    }
    let dest = data_subdir(&app, "covers")?.join(format!("{id}.jpg"));
    fs::write(&dest, data).map_err(|e| e.to_string())?;
    Ok(format!("covers/{id}.jpg"))
}

/// Borra archivos de la biblioteca a partir de sus rutas relativas (`library/…`, `covers/…`).
#[tauri::command]
pub async fn delete_book_files(app: AppHandle, paths: Vec<String>) -> Result<(), String> {
    let root = app_data(&app)?;
    for rel in paths {
        let path = library_file(&root, &rel)?;
        match fs::remove_file(&path) {
            Ok(()) => {}
            // Si ya no existe, no hay nada que borrar
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

/// Pide una ruta con el diálogo de guardar y escribe el texto. Devuelve la ruta o None si se cancela.
#[tauri::command]
pub async fn export_text(
    app: AppHandle,
    default_name: String,
    contents: String,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter("Markdown", &["md"])
        .blocking_save_file();
    let Some(file_path) = picked else {
        return Ok(None);
    };
    let path = file_path.into_path().map_err(|e| e.to_string())?;
    fs::write(&path, contents).map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::{detect_format, library_file, split_library_path};
    use std::path::Path;

    #[test]
    fn only_library_and_cover_files_are_accepted() {
        assert_eq!(split_library_path("library/ab12.epub"), Some(("library", "ab12.epub")));
        assert_eq!(split_library_path("covers/3f2a-9c.jpg"), Some(("covers", "3f2a-9c.jpg")));
        for bad in [
            "../evil.epub",
            "library/../evil",
            "library/sub/x.epub",
            "library\\x.epub",
            "/library/x.epub",
            "C:/x.epub",
            "C:\\Users\\me\\library\\x.epub",
            "library/",
            "library/.hidden",
            "library/x.epub.part",
            "other/x.epub",
            "data.json",
            "x.epub",
        ] {
            assert_eq!(split_library_path(bad), None, "{bad}");
        }
    }

    #[test]
    fn resolves_relative_paths_inside_the_data_directory() {
        let root = Path::new("data");
        assert_eq!(library_file(root, "library/a.epub").unwrap(), root.join("library").join("a.epub"));
        assert_eq!(library_file(root, "../a.epub"), Err("ERR:outside_library:../a.epub".to_string()));
    }

    #[test]
    fn detects_supported_formats() {
        assert_eq!(detect_format("Libro.EPUB"), Some("epub"));
        assert_eq!(detect_format("novela.fb2.zip"), Some("fbz"));
        assert_eq!(detect_format("comic.cbz"), Some("cbz"));
        assert_eq!(detect_format("kindle.azw3"), Some("azw3"));
        assert_eq!(detect_format("doc.pdf"), None);
        assert_eq!(detect_format("sin_extension"), None);
    }
}
