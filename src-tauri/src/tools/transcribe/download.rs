//! Mengunduh model sekali saja, dengan progres, batal, dan cek checksum.

use std::{
    fs::File,
    io::Write,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use sha2::{Digest, Sha256};
use tauri::ipc::Channel;

pub struct Model {
    pub file: &'static str,
    url: &'static str,
    size: u64,
    sha256: &'static str,
}

pub const SMALL: Model = Model {
    file: "ggml-small.bin",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.bin",
    size: 487_601_967,
    sha256: "1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b",
};

/// File baru muncul di `destination` kalau unduhannya utuh.
pub async fn download(
    model: &Model,
    destination: &Path,
    cancelled: &AtomicBool,
    on_progress: Channel<f32>,
) -> Result<(), String> {
    let part = destination.with_extension("part");
    let result = fetch(model, &part, cancelled, on_progress).await;
    if result.is_err() {
        let _ = std::fs::remove_file(&part);
        return result;
    }
    std::fs::rename(&part, destination).map_err(|e| e.to_string())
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

    // Butuh internet (±75 MB): cargo test -- --ignored downloads_and_verifies
    #[test]
    #[ignore]
    fn downloads_and_verifies() {
        let tiny = Model {
            file: "ggml-tiny.bin",
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.bin",
            size: 77_691_713,
            sha256: "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21",
        };
        let destination = std::env::temp_dir().join(tiny.file);
        let channel = Channel::new(|_| Ok(()));

        let result = tauri::async_runtime::block_on(download(
            &tiny,
            &destination,
            &AtomicBool::new(false),
            channel,
        ));

        assert!(result.is_ok(), "{result:?}");
        assert_eq!(std::fs::metadata(&destination).unwrap().len(), tiny.size);
        std::fs::remove_file(destination).unwrap();
    }
}
