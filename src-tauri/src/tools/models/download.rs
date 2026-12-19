//! Mengunduh model sekali saja, dengan progres, batal, dan cek checksum.

use std::{
    fs::{self, File},
    io::Write,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use sha2::{Digest, Sha256};
use tauri::ipc::Channel;

use super::catalog::{Kind, Model};

/// Model baru muncul di `folder` kalau unduhannya utuh.
pub async fn download(
    model: &Model,
    folder: &Path,
    cancelled: &AtomicBool,
    on_progress: Channel<f32>,
) -> Result<(), String> {
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let destination = folder.join(model.name());
    let part = folder.join(format!("{}.part", model.name()));

    let result = match fetch(model, &part, cancelled, on_progress).await {
        Ok(()) => match model.kind {
            Kind::File(_) => fs::rename(&part, &destination).map_err(|e| e.to_string()),
            Kind::Zip(_) => unpack(&part, &destination),
        },
        Err(e) => Err(e),
    };
    // Sisa unduhan (atau zip yang sudah dibongkar) tidak dipakai lagi.
    let _ = fs::remove_file(&part);
    result
}

/// Menyalin isi folder `models/` di dalam zip ke `destination`.
fn unpack(archive: &Path, destination: &Path) -> Result<(), String> {
    let error = |e: &dyn std::fmt::Display| format!("Gagal membongkar model: {e}");
    let file = File::open(archive).map_err(|e| error(&e))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|e| error(&e))?;

    // Dibongkar ke folder sementara dulu supaya tidak pernah setengah jadi.
    let temp = destination.with_extension("tmp");
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|e| error(&e))?;

    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|e| error(&e))?;
        // enclosed_name menolak path yang mencoba keluar dari folder tujuan.
        let Some(path) = entry.enclosed_name() else {
            continue;
        };
        let (Ok(inside), true) = (path.strip_prefix("models"), entry.is_file()) else {
            continue;
        };
        let Some(name) = inside.file_name() else {
            continue;
        };
        let mut output = File::create(temp.join(name)).map_err(|e| error(&e))?;
        std::io::copy(&mut entry, &mut output).map_err(|e| error(&e))?;
    }

    fs::rename(&temp, destination).map_err(|e| error(&e))
}

async fn fetch(
    model: &Model,
    part: &Path,
    cancelled: &AtomicBool,
    on_progress: Channel<f32>,
) -> Result<(), String> {
    let failed = |e: reqwest::Error| format!("Unduhan gagal: {e}");
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(failed)?;
    let mut response = client
        .get(model.url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(failed)?;

    let mut file = File::create(part).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut received = 0u64;
    let mut reported = 0u64;

    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Dibatalkan".into());
        }
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        hasher.update(&chunk);
        received += chunk.len() as u64;

        // Cukup kirim tiap naik 1%, bukan tiap potongan data.
        let percent = received * 100 / model.size;
        if percent > reported {
            reported = percent;
            let _ = on_progress.send(percent.min(100) as f32);
        }
    }

    let digest: String = hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if digest != model.sha256 {
        return Err("Unduhan rusak atau tidak lengkap. Coba lagi.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::models::catalog::REALESRGAN;
    use zip::write::SimpleFileOptions;

    #[test]
    fn unpacks_only_the_models_folder() {
        let folder = std::env::temp_dir().join("toolbelt-test-unpack");
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        let archive = folder.join("a.zip");

        let mut zip = zip::ZipWriter::new(File::create(&archive).unwrap());
        for name in ["models/a.bin", "lain.exe", "../keluar.txt"] {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"isi").unwrap();
        }
        zip.finish().unwrap();

        let destination = folder.join("hasil");
        unpack(&archive, &destination).unwrap();

        let names: Vec<_> = fs::read_dir(&destination)
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(names, ["a.bin"]);
        fs::remove_dir_all(folder).unwrap();
    }

    // Butuh internet (±45 MB): cargo test -- --ignored downloads_and_unpacks
    #[test]
    #[ignore]
    fn downloads_and_unpacks() {
        let folder = std::env::temp_dir().join("toolbelt-test-download");
        let _ = fs::remove_dir_all(&folder);
        let channel = Channel::new(|_| Ok(()));

        let result = tauri::async_runtime::block_on(download(
            &REALESRGAN,
            &folder,
            &AtomicBool::new(false),
            channel,
        ));

        assert!(result.is_ok(), "{result:?}");
        assert!(folder.join("realesrgan/realesrgan-x4plus.bin").is_file());
        assert!(!folder.join("realesrgan.part").exists());
        fs::remove_dir_all(folder).unwrap();
    }
}
