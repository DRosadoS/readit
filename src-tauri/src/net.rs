//! Red del catálogo: páginas de búsqueda (OPDS / APIs), portadas y descarga de libros.
//! Se hace en Rust para no depender de CORS ni abrir la CSP del WebView a internet:
//! la interfaz solo recibe texto, bytes de imagen o el libro ya guardado en la biblioteca.

use crate::files::{self, ImportedFile};
use futures_util::StreamExt;
use reqwest::header::CONTENT_TYPE;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::ipc::{Channel, Response};
use tauri::AppHandle;

const MAX_PAGE: usize = 8 << 20;
const MAX_IMAGE: usize = 5 << 20;
const MAX_BOOK: u64 = 400 << 20;

fn client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    if let Some(c) = CLIENT.get() {
        return Ok(c);
    }
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        // El mismo proveedor que instala el actualizador de Tauri: así no se compila otra librería TLS
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let built = reqwest::Client::builder()
        .user_agent(concat!(
            "ReadIt/",
            env!("CARGO_PKG_VERSION"),
            " (lector de libros para Windows; +https://github.com/DRosadoS/readit-releases)"
        ))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    Ok(CLIENT.get_or_init(|| built))
}

fn net_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "El servidor tardó demasiado en responder".into()
    } else if e.is_connect() {
        "No se pudo conectar con el servidor. ¿Hay conexión a internet?".into()
    } else {
        e.to_string()
    }
}

async fn get(url: &str, timeout: Duration) -> Result<reqwest::Response, String> {
    let parsed = reqwest::Url::parse(url).map_err(|_| format!("Dirección no válida: {url}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Solo se admiten direcciones http y https".into());
    }
    let resp = client()?
        .get(parsed)
        .timeout(timeout)
        .send()
        .await
        .map_err(net_error)?;
    let status = resp.status();
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err("Este catálogo pide usuario y contraseña".into());
    }
    if !status.is_success() {
        return Err(format!("El servidor respondió con un error ({status})"));
    }
    Ok(resp)
}

fn content_type(resp: &reqwest::Response) -> String {
    resp.headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

async fn read_limited(resp: reqwest::Response, max: usize) -> Result<Vec<u8>, String> {
    if resp.content_length().is_some_and(|n| n > max as u64) {
        return Err("La respuesta es demasiado grande".into());
    }
    let mut out = Vec::new();
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(net_error)?;
        if out.len() + chunk.len() > max {
            return Err("La respuesta es demasiado grande".into());
        }
        out.extend_from_slice(&chunk);
    }
    Ok(out)
}

/// Descarga una página de catálogo (OPDS, JSON de una API…) como texto.
#[tauri::command]
pub async fn catalog_fetch(url: String) -> Result<String, String> {
    let resp = get(&url, Duration::from_secs(30)).await?;
    let bytes = read_limited(resp, MAX_PAGE).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Descarga una portada. Solo acepta imágenes.
#[tauri::command]
pub async fn catalog_image(url: String) -> Result<Response, String> {
    let resp = get(&url, Duration::from_secs(30)).await?;
    if !content_type(&resp).starts_with("image/") {
        return Err("La portada no es una imagen".into());
    }
    Ok(Response::new(read_limited(resp, MAX_IMAGE).await?))
}

#[derive(Clone, Serialize)]
pub struct DownloadProgress {
    received: u64,
    total: Option<u64>,
}

/// Comprueba la firma del archivo para no guardar una página de error como si fuera un libro.
fn looks_like_book(format: &str, head: &[u8]) -> bool {
    match format {
        "epub" | "cbz" | "fbz" => head.starts_with(b"PK"),
        "mobi" | "azw" | "azw3" => head.len() >= 68 && &head[60..68] == b"BOOKMOBI",
        "fb2" => {
            let text = String::from_utf8_lossy(&head[..head.len().min(512)]).to_lowercase();
            text.contains("<?xml") || text.contains("<fictionbook")
        }
        _ => false,
    }
}

async fn download_to(
    url: &str,
    format: &str,
    tmp: &Path,
    on_progress: &Channel<DownloadProgress>,
) -> Result<String, String> {
    let resp = get(url, Duration::from_secs(15 * 60)).await?;
    if content_type(&resp).starts_with("text/html") {
        return Err("El servidor no devolvió un libro".into());
    }
    let total = resp.content_length();
    if total.is_some_and(|n| n > MAX_BOOK) {
        return Err("El libro es demasiado grande".into());
    }
    let mut file = fs::File::create(tmp).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut received: u64 = 0;
    let mut last_report: u64 = 0;
    let mut head: Vec<u8> = Vec::new();
    let mut stream = resp.bytes_stream();
    let _ = on_progress.send(DownloadProgress { received: 0, total });
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(net_error)?;
        received += chunk.len() as u64;
        if received > MAX_BOOK {
            return Err("El libro es demasiado grande".into());
        }
        if head.len() < 512 {
            head.extend_from_slice(&chunk[..chunk.len().min(512 - head.len())]);
        }
        hasher.update(&chunk);
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        if received - last_report >= 128 * 1024 {
            last_report = received;
            let _ = on_progress.send(DownloadProgress { received, total });
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    let _ = on_progress.send(DownloadProgress { received, total });
    if !looks_like_book(format, &head) {
        return Err("El archivo descargado no es un libro válido".into());
    }
    Ok(hex::encode(hasher.finalize()))
}

/// Descarga un libro del catálogo y lo guarda en la biblioteca, igual que `import_book`.
/// `file_name` decide el formato (p. ej. «pg2000.epub»). El progreso llega por `on_progress`.
#[tauri::command]
pub async fn download_book(
    app: AppHandle,
    url: String,
    file_name: String,
    on_progress: Channel<DownloadProgress>,
) -> Result<ImportedFile, String> {
    let format =
        files::detect_format(&file_name).ok_or_else(|| format!("Formato no soportado: {file_name}"))?;
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    let tmp = files::library_dir(&app)?.join(format!("descarga-{nanos}.part"));
    let hash = match download_to(&url, format, &tmp, &on_progress).await {
        Ok(hash) => hash,
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            return Err(e);
        }
    };
    files::store_downloaded(&app, &tmp, hash, format, file_name)
}
