//! Discord Rich Presence: «Jugando a ReadIt · Don Quijote · 42 %» en el perfil de Discord.
//!
//! Un hilo propio mantiene la conexión con el Discord de escritorio (tubería local
//! `discord-ipc-N`). La interfaz solo manda la actividad deseada; el hilo la aplica
//! cuando puede: si Discord no está abierto lo reintenta cada pocos segundos, respeta
//! el límite de Discord (5 cambios cada 20 s) y se reconecta si Discord se reinicia.

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use serde::Deserialize;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Application ID de «ReadIt» en el portal de desarrolladores de Discord. Su nombre es el
/// que aparece en el perfil («Jugando a ReadIt»). Vacío = Rich Presence desactivado.
const APP_ID: &str = "1580690704860971030";

const LOGO_URL: &str = "https://raw.githubusercontent.com/DRosadoS/readit-releases/main/logo.png";
const DOWNLOAD_URL: &str = "https://github.com/DRosadoS/readit-releases/releases/latest";

/// Separación mínima entre cambios: Discord admite 5 cada 20 s.
const MIN_GAP: Duration = Duration::from_secs(4);
/// Cada cuánto se reintenta conectar si Discord no está abierto.
const RETRY: Duration = Duration::from_secs(15);
/// Cada cuánto se reenvía la actividad para detectar que Discord se cerró o reinició.
const KEEPALIVE: Duration = Duration::from_secs(60);

#[derive(Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Presence {
    details: String,
    state: Option<String>,
    /// Inicio de la actividad (ms desde 1970): Discord muestra el tiempo transcurrido.
    start: Option<i64>,
    large_text: Option<String>,
    /// Texto del botón de descarga, en el idioma de la app.
    button: Option<String>,
}

pub struct DiscordState(Mutex<Sender<Option<Presence>>>);

impl DiscordState {
    pub fn start() -> Self {
        let (tx, rx) = mpsc::channel();
        if !APP_ID.is_empty() {
            std::thread::Builder::new()
                .name("discord-presence".into())
                .spawn(move || worker(rx))
                .expect("no se pudo crear el hilo de Discord");
        }
        DiscordState(Mutex::new(tx))
    }
}

/// Cambia la actividad mostrada en Discord (`None` = no mostrar nada).
#[tauri::command]
pub fn discord_set_presence(state: tauri::State<'_, DiscordState>, presence: Option<Presence>) {
    let _ = state.0.lock().unwrap().send(presence);
}

/// Recorta a lo que admite Discord (2–128 caracteres por campo).
fn fit(text: &str) -> String {
    let mut s: String = text.trim().chars().take(128).collect();
    while s.chars().count() < 2 {
        s.push(' ');
    }
    s
}

fn send(client: &mut DiscordIpcClient, p: &Presence) -> Result<(), discord_rich_presence::error::Error> {
    let details = fit(&p.details);
    let state = p.state.as_deref().map(fit);
    let large_text = fit(p.large_text.as_deref().unwrap_or("ReadIt"));
    let button = fit(p.button.as_deref().unwrap_or("Download ReadIt"));
    let mut act = activity::Activity::new()
        .activity_type(activity::ActivityType::Playing)
        .details(details.as_str())
        .assets(
            activity::Assets::new()
                .large_image(LOGO_URL)
                .large_text(large_text.as_str()),
        )
        .buttons(vec![activity::Button::new(button.as_str(), DOWNLOAD_URL)]);
    if let Some(state) = state.as_deref() {
        act = act.state(state);
    }
    if let Some(start) = p.start {
        act = act.timestamps(activity::Timestamps::new().start(start));
    }
    client.set_activity(act)?;
    // Discord responde a cada orden: se lee para que la tubería no se llene
    let (_, reply) = client.recv()?;
    if reply.get("evt").and_then(|e| e.as_str()) == Some("ERROR") {
        eprintln!("Discord rechazó la actividad: {reply}");
    } else if cfg!(debug_assertions) {
        eprintln!("Discord: actividad aplicada: {}", reply["data"]);
    }
    Ok(())
}

fn worker(rx: Receiver<Option<Presence>>) {
    let mut client: Option<DiscordIpcClient> = None;
    let mut wanted: Option<Presence> = None;
    let mut shown: Option<Presence> = None;
    let mut last_change = Instant::now() - MIN_GAP;

    loop {
        // Esperar una orden nueva; mientras haya algo pendiente, despertar para reintentar
        let timeout = if wanted != shown {
            RETRY
        } else if shown.is_some() {
            KEEPALIVE
        } else {
            Duration::from_secs(3600)
        };
        match rx.recv_timeout(timeout) {
            Ok(p) => wanted = p,
            Err(RecvTimeoutError::Timeout) => {
                if wanted == shown && shown.is_some() {
                    shown = None // fuerza el reenvío (comprueba que la conexión sigue viva)
                }
            }
            Err(RecvTimeoutError::Disconnected) => break,
        }

        // Respetar el límite de Discord; mientras tanto, quedarse con la orden más reciente
        let wait = MIN_GAP.saturating_sub(last_change.elapsed());
        if !wait.is_zero() {
            std::thread::sleep(wait);
        }
        while let Ok(p) = rx.try_recv() {
            wanted = p;
        }
        if wanted == shown {
            continue;
        }

        match &wanted {
            None => {
                if let Some(mut c) = client.take() {
                    let _ = c.clear_activity();
                    let _ = c.recv();
                    let _ = c.close();
                }
                shown = None;
            }
            Some(p) => {
                if client.is_none() {
                    let mut c = DiscordIpcClient::new(APP_ID);
                    if c.connect().is_err() {
                        continue; // Discord no está abierto: se reintenta en RETRY
                    }
                    client = Some(c);
                }
                match send(client.as_mut().unwrap(), p) {
                    Ok(()) => shown = wanted.clone(),
                    Err(_) => {
                        // Discord se cerró o reinició: reconectar en el siguiente intento
                        client = None;
                        shown = None;
                    }
                }
            }
        }
        last_change = Instant::now();
    }
}
