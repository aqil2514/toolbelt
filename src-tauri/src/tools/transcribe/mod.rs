//! Speech-to-text memakai whisper.cpp.

use std::{
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use tauri::{
    AppHandle, Manager, State,
    ipc::{Channel, InvokeBody, Request},
};

use super::{models, process};

pub(crate) mod whisper;

#[derive(Default)]
pub struct Transcriber {
    pub(crate) process: process::Slot,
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

/// Menghapus sisa audio dari sesi sebelumnya.
pub fn clear(app: &AppHandle) {
    if let Ok(folder) = work_folder(app) {
        let _ = std::fs::remove_dir_all(folder);
    }
}

/// Menerima WAV 16 kHz yang sudah dikonversi di tampilan.
#[tauri::command]
pub async fn save_audio(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Data audio tidak ditemukan.".into());
    };
    let folder = work_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    // Nama unik: tiap tab punya rekamannya sendiri.
    let path = folder.join(format!("audio-{}.wav", time.as_nanos()));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
pub async fn transcribe(
    app: AppHandle,
    audio: String,
    language: String,
    on_progress: Channel<f32>,
    state: State<'_, Transcriber>,
) -> Result<Transcript, String> {
    let audio = PathBuf::from(audio);
    if audio.parent() != Some(work_folder(&app)?.as_path()) {
        return Err("Sumber bukan file audio sementara.".into());
    }
    if state.process.lock().unwrap().is_some() {
        let _ = std::fs::remove_file(&audio);
        return Err("Transkrip lain sedang berjalan. Tunggu sampai selesai.".into());
    }
    let output = audio.with_extension("");
    let args = whisper::build_args(
        &models::path(&app, &models::catalog::WHISPER)?
            .display()
            .to_string(),
        &audio.display().to_string(),
        &output.display().to_string(),
        &language,
    )?;

    let exe = process::sidecar("whisper-cli.exe")?;
    let slot = state.process.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let result = process::run(exe, args, slot, whisper::parse_progress, on_progress)
            .and_then(|()| read_transcript(&output));
        for file in [
            &audio,
            &output.with_extension("txt"),
            &output.with_extension("srt"),
        ] {
            let _ = std::fs::remove_file(file);
        }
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
