mod backup;
mod discord;
mod files;
mod net;

use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_sql::{Migration, MigrationKind};

const DB_URL: &str = "sqlite:readit.db";

/// Archivos recibidos por línea de comandos ("Abrir con ReadIt") antes de que
/// el frontend esté listo. El frontend los recoge con `take_pending_open`.
#[derive(Default)]
struct PendingOpen(Mutex<Vec<String>>);

fn book_args(args: impl IntoIterator<Item = String>) -> Vec<String> {
    args.into_iter()
        .skip(1) // el primer argumento es el ejecutable
        .filter(|a| !a.starts_with('-') && files::detect_format(a).is_some())
        .collect()
}

#[tauri::command]
fn take_pending_open(state: tauri::State<'_, PendingOpen>) -> Vec<String> {
    std::mem::take(&mut *state.0.lock().unwrap())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "esquema inicial",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "rutas relativas",
            sql: include_str!("../migrations/002_relative_paths.sql"),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        // Debe registrarse primero: si ya hay una instancia abierta, le pasa los
        // archivos y enfoca su ventana en lugar de abrir otra.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            let paths = book_args(args);
            if !paths.is_empty() {
                let _ = app.emit("open-files", paths);
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(discord::DiscordState::start())
        .manage(PendingOpen(Mutex::new(book_args(std::env::args()))))
        .invoke_handler(tauri::generate_handler![
            take_pending_open,
            files::import_book,
            files::import_book_bytes,
            files::save_cover,
            files::delete_book_files,
            files::export_text,
            backup::create_backup,
            backup::open_backup,
            backup::restore_backup_files,
            net::catalog_fetch,
            net::catalog_image,
            net::download_book,
            discord::discord_set_presence,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar ReadIt");
}
