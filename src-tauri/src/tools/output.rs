//! Hasil proses disimpan sementara di cache aplikasi untuk pratinjau.
//! File baru ditulis ke tujuan pilihan pengguna lewat `save_result`.

use image::DynamicImage;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request},
};

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(cache.join("results"))
}

/// Menghapus hasil dari sesi sebelumnya.
pub fn clear(app: &AppHandle) {
    if let Ok(folder) = folder(app) {
        // Gagal (misalnya foldernya belum ada) tidak masalah.
        let _ = std::fs::remove_dir_all(folder);
    }
}

/// Path PNG sementara yang baru. `input` dan hasilnya boleh dibaca oleh tampilan.
pub fn temp_output(app: &AppHandle, input: &str) -> Result<PathBuf, String> {
    let folder = folder(app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let output = folder.join(format!("{}.png", time.as_millis()));

    let scope = app.asset_protocol_scope();
    scope.allow_file(input).map_err(|e| e.to_string())?;
    scope.allow_file(&output).map_err(|e| e.to_string())?;

    Ok(output)
}

/// Menampung JPEG yang dibuat di tampilan (lembar pas foto) sebagai hasil
/// sementara, supaya bisa disimpan lewat `save_result`.
#[tauri::command]
pub async fn stage_result(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Data gambar tidak ditemukan.".into());
    };
    let folder = folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let path = folder.join(format!("lembar-{}.jpg", time.as_millis()));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;

    Ok(path.display().to_string())
}

/// Menyalin hasil sementara ke `destination`, diubah formatnya bila perlu.
#[tauri::command]
pub async fn save_result(
    app: AppHandle,
    source: String,
    destination: String,
) -> Result<(), String> {
    // Hanya file hasil kita sendiri yang boleh disalin.
    if Path::new(&source).parent() != Some(folder(&app)?.as_path()) {
        return Err("Sumber bukan file hasil.".into());
    }

    tauri::async_runtime::spawn_blocking(move || write(Path::new(&source), Path::new(&destination)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("Gagal menyimpan gambar: {e}"))
}

fn write(source: &Path, destination: &Path) -> image::ImageResult<()> {
    let extension = destination
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();

    let same_jpeg = matches!(extension.as_str(), "jpg" | "jpeg")
        && source.extension().is_some_and(|e| e == "jpg");

    match extension.as_str() {
        // Disalin apa adanya: tidak turun kualitas, informasi DPI tetap ada.
        _ if same_jpeg => {
            std::fs::copy(source, destination)?;
            Ok(())
        }
        "png" => {
            std::fs::copy(source, destination)?;
            Ok(())
        }
        // JPEG tidak mendukung alpha.
        "jpg" | "jpeg" => DynamicImage::from(image::open(source)?.into_rgb8()).save(destination),
        _ => image::open(source)?.save(destination),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    #[test]
    fn converts_to_the_destination_format() {
        let folder = std::env::temp_dir().join(format!("toolbelt-test-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let source = folder.join("source.png");
        RgbaImage::from_pixel(4, 4, Rgba([200, 0, 0, 255]))
            .save(&source)
            .unwrap();

        for name in ["a.png", "a.jpg", "a.webp"] {
            write(&source, &folder.join(name)).unwrap();
            assert_eq!(image::open(folder.join(name)).unwrap().width(), 4);
        }

        // JPEG ke JPEG tidak dikompres ulang.
        let jpeg = folder.join("source.jpg");
        write(&source, &jpeg).unwrap();
        write(&jpeg, &folder.join("salinan.jpg")).unwrap();
        assert_eq!(
            std::fs::read(&jpeg).unwrap(),
            std::fs::read(folder.join("salinan.jpg")).unwrap()
        );

        std::fs::remove_dir_all(folder).unwrap();
    }
}
