//! File masukan. Gambar: dari pilih file, seret-lepas, atau tempel dari clipboard.

use image::ImageFormat;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request},
};

const EXTENSIONS: [&str; 4] = ["jpg", "jpeg", "png", "webp"];
const MEDIA_EXTENSIONS: [&str; 9] = [
    "mp3", "wav", "m4a", "mp4", "ogg", "opus", "flac", "aac", "webm",
];

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(cache.join("pasted"))
}

/// Menghapus gambar tempelan dari sesi sebelumnya.
pub fn clear(app: &AppHandle) {
    if let Ok(folder) = folder(app) {
        // Gagal (misalnya foldernya belum ada) tidak masalah.
        let _ = std::fs::remove_dir_all(folder);
    }
}

/// Mengizinkan tampilan membaca gambar ini untuk preview.
#[tauri::command]
pub fn allow_preview(app: AppHandle, path: String) -> Result<(), String> {
    allow(&app, &path, &EXTENSIONS, "Hanya JPG, PNG, atau WEBP.")
}

/// Sama seperti `allow_preview`, untuk rekaman audio atau video.
#[tauri::command]
pub fn allow_media(app: AppHandle, path: String) -> Result<(), String> {
    allow(
        &app,
        &path,
        &MEDIA_EXTENSIONS,
        "Format rekaman tidak didukung.",
    )
}

fn allow(app: &AppHandle, path: &str, allowed: &[&str], message: &str) -> Result<(), String> {
    let extension = Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !allowed.contains(&extension.as_str()) {
        return Err(message.into());
    }

    app.asset_protocol_scope()
        .allow_file(path)
        .map_err(|e| e.to_string())
}

/// Gambar dari clipboard tidak punya path, jadi disimpan dulu sebagai file.
#[tauri::command]
pub async fn save_pasted(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Data gambar tidak ditemukan.".into());
    };
    let extension = extension_of(bytes).ok_or("Hanya JPG, PNG, atau WEBP.")?;

    let folder = folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let path = folder.join(format!("tempel-{}.{extension}", time.as_millis()));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;

    Ok(path.display().to_string())
}

/// Format dikenali dari isi file, bukan dari namanya.
fn extension_of(bytes: &[u8]) -> Option<&'static str> {
    match image::guess_format(bytes).ok()? {
        ImageFormat::Png => Some("png"),
        ImageFormat::Jpeg => Some("jpg"),
        ImageFormat::WebP => Some("webp"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_format_from_content() {
        assert_eq!(extension_of(b"\x89PNG\r\n\x1a\n"), Some("png"));
        assert_eq!(extension_of(b"\xff\xd8\xff\xe0"), Some("jpg"));
        assert_eq!(extension_of(b"RIFF\0\0\0\0WEBP"), Some("webp"));
        assert_eq!(extension_of(b"bukan gambar"), None);
    }
}
