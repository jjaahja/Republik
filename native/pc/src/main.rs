// Ohne Konsolenfenster unter Windows
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

/// Das Fenster zeigt die App selbst oder einen Server, den man in den Einstellungen eingibt.
/// Fremde Seiten bekommen keinen Zugriff auf den Rechner: Es gibt keine Befehle und keine Freigaben.
fn erlaubt(u: &Url) -> bool {
    match u.scheme() {
        "tauri" | "https" => true,
        // Windows liefert die App unter http://tauri.localhost aus. Der Rest ist zum Ausprobieren auf dem eigenen Rechner
        "http" => matches!(
            u.host_str(),
            Some("tauri.localhost" | "localhost" | "127.0.0.1")
        ),
        _ => false,
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "spiel", WebviewUrl::default())
                .title("Weltlage")
                .inner_size(1360.0, 860.0)
                .min_inner_size(360.0, 560.0)
                .on_navigation(erlaubt)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Das Fenster ließ sich nicht öffnen");
}
