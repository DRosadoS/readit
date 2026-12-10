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

fn app_data(app: &AppHandle) -> Result<PathBuf, String> {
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
        hash,
        path: dest.to_string_lossy().into_owned(),
        format: format.into(),
        file_name,
    })
}

fn header(request: &Request<'_>, name: &str) -> Result<String, String> {
    let raw = request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| format!("Falta la cabecera {name}"))?;
    urlencoding::decode(raw)
        .map(|s| s.into_owned())
        .map_err(|e| e.to_string())
}

fn raw_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(data) => Ok(data),
        _ => Err("Se esperaba un cuerpo binario".into()),
    }
}

/// Importa un libro a partir de una ruta del disco (diálogo de abrir o "Abrir con").
#[tauri::command]
pub async fn import_book(app: AppHandle, path: String) -> Result<ImportedFile, String> {
    let src = PathBuf::from(&path);
    let file_name = src
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or("Ruta no válida")?;
    let format =
        detect_format(&file_name).ok_or_else(|| format!("Formato no soportado: {file_name}"))?;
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
        detect_format(&file_name).ok_or_else(|| format!("Formato no soportado: {file_name}"))?;
    let hash = hex::encode(Sha256::digest(data));
    store(&app, hash, format, file_name, |dest| fs::write(dest, data))
}

/// Guarda la portada (JPEG ya redimensionado en el frontend) como `covers/{id}.jpg`.
#[tauri::command]
pub async fn save_cover(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let data = raw_body(&request)?;
    let id = header(&request, "x-book-id")?;
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("Identificador de libro no válido".into());
    }
    let dest = data_subdir(&app, "covers")?.join(format!("{id}.jpg"));
    fs::write(&dest, data).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

/// Borra archivos de la biblioteca. Solo acepta rutas dentro de la carpeta de datos.
#[tauri::command]
pub async fn delete_book_files(app: AppHandle, paths: Vec<String>) -> Result<(), String> {
    let root = fs::canonicalize(app_data(&app)?).map_err(|e| e.to_string())?;
    for p in paths {
        // Si ya no existe, no hay nada que borrar
        let Ok(path) = fs::canonicalize(&p) else { continue };
        if !path.starts_with(&root) {
            return Err(format!("Ruta fuera de la biblioteca: {p}"));
        }
        fs::remove_file(&path).map_err(|e| e.to_string())?;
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
    use super::detect_format;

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
