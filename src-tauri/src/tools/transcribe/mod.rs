//! Speech-to-text memakai whisper.cpp.

use std::{
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
};

use serde::Serialize;
use tauri::{
    AppHandle, Manager, State,
    ipc::{Channel, InvokeBody, Request},
};

use super::process;

mod download;
mod whisper;

#[derive(Default)]
pub struct Transcriber {
    process: process::Slot,
    cancel_download: Arc<AtomicBool>,
}

#[derive(Serialize)]
pub struct Transcript {
    text: String,
    srt: String,
}

fn work_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(cache.join("transcribe"))
}

fn model_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("models").join(download::SMALL.file))
}

/// Menghapus sisa audio dari sesi sebelumnya.
pub fn clear(app: &AppHandle) {
    if let Ok(folder) = work_folder(app) {
        let _ = std::fs::remove_dir_all(folder);
    }
}

#[tauri::command]
pub fn model_ready(app: AppHandle) -> Result<bool, String> {
    Ok(model_path(&app)?.is_file())
}

#[tauri::command]
pub async fn download_model(
    app: AppHandle,
    on_progress: Channel<f32>,
    state: State<'_, Transcriber>,
) -> Result<(), String> {
    let path = model_path(&app)?;
    std::fs::create_dir_all(path.parent().expect("path model punya folder"))
        .map_err(|e| e.to_string())?;

    let cancelled = state.cancel_download.clone();
    cancelled.store(false, Ordering::Relaxed);
    download::download(&download::SMALL, &path, &cancelled, on_progress).await
}

#[tauri::command]
pub fn cancel_download(state: State<'_, Transcriber>) {
    state.cancel_download.store(true, Ordering::Relaxed);
}

/// Menerima WAV 16 kHz yang sudah dikonversi di tampilan.
#[tauri::command]
pub async fn save_audio(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Data audio tidak ditemukan.".into());
    };
    let folder = work_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = folder.join("audio.wav");
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
pub async fn transcribe(
    app: AppHandle,
    language: String,
    on_progress: Channel<f32>,
    state: State<'_, Transcriber>,
) -> Result<Transcript, String> {
    let folder = work_folder(&app)?;
    let audio = folder.join("audio.wav");
    let output = folder.join("hasil");
    let args = whisper::build_args(
        &model_path(&app)?.display().to_string(),
        &audio.display().to_string(),
        &output.display().to_string(),
        &language,
    )?;

    let exe = process::sidecar("whisper-cli.exe")?;
    let slot = state.process.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let result = process::run(exe, args, slot, whisper::parse_progress, on_progress)
            .and_then(|()| read_transcript(&output));
        let _ = std::fs::remove_dir_all(folder);
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

fn read_transcript(output: &Path) -> Result<Transcript, String> {
    let read = |extension| {
        std::fs::read(output.with_extension(extension))
            .map(|bytes| String::from_utf8_lossy(&bytes).trim().to_string())
            .map_err(|e| format!("Hasil transkrip tidak terbaca: {e}"))
    };
    Ok(Transcript {
        text: read("txt")?,
        srt: read("srt")?,
    })
}

#[tauri::command]
pub fn cancel_transcribe(state: State<'_, Transcriber>) -> Result<(), String> {
    process::cancel(&state.process)
}

#[tauri::command]
pub fn save_text(destination: String, contents: String) -> Result<(), String> {
    let extension = Path::new(&destination)
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase);
    if !matches!(extension.as_deref(), Some("txt" | "srt")) {
        return Err("Simpan sebagai .txt atau .srt.".into());
    }
    std::fs::write(destination, contents).map_err(|e| e.to_string())
}
