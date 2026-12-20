//! Unduh Media: mengambil gambar, video, atau suara dari link memakai yt-dlp,
//! lalu (bila dipilih) meneruskannya ke alat lain dalam satu proses.
//!
//! yt-dlp dan ffmpeg tidak ikut installer. Keduanya diunduh saat pertama
//! dibutuhkan ke folder data aplikasi (`pengunduh/`), seperti model AI.

mod info;
mod install;
mod pipeline;
mod runner;
mod ytdlp;

use std::{
    path::PathBuf,
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use serde::Serialize;
use tauri::{AppHandle, Manager, State, ipc::Channel};

use super::{process, queue::Tool};

#[derive(Default)]
pub struct Media {
    /// yt-dlp atau ffmpeg yang sedang berjalan.
    slot: process::Slot,
    /// Alat lain yang sedang dipakai sebagai langkah (slot-nya milik alat itu).
    step: Mutex<Option<Tool>>,
    running: AtomicBool,
    cancel: AtomicBool,
    installing: AtomicBool,
    cancel_install: AtomicBool,
}

impl Media {
    /// Sedang mengunduh media atau memasang pengunduh.
    pub fn busy(&self) -> bool {
        self.running.load(Ordering::Relaxed) || self.installing.load(Ordering::Relaxed)
    }
}

fn tools_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("pengunduh"))
}

pub(crate) fn yt_dlp_exe(app: &AppHandle) -> Result<PathBuf, String> {
    let exe = tools_folder(app)?.join(install::YT_DLP_EXE);
    if exe.is_file() {
        Ok(exe)
    } else {
        Err("yt-dlp belum dipasang. Pasang dulu dari panel Unduh Media.".into())
    }
}

pub(crate) fn ffmpeg_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let folder = tools_folder(app)?.join(install::FFMPEG_DIR);
    if folder.join("ffmpeg.exe").is_file() {
        Ok(folder)
    } else {
        Err("ffmpeg belum dipasang. Pasang dulu dari panel Unduh Media.".into())
    }
}

/// Hasil unduhan dan hasil antara per langkah, untuk pratinjau.
fn work_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(cache.join("unduh-media"))
}

/// Menghapus hasil antara dari sesi sebelumnya.
pub fn clear(app: &AppHandle) {
    if let Ok(folder) = work_folder(app) {
        let _ = std::fs::remove_dir_all(folder);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolsStatus {
    /// Versi yt-dlp, atau `None` bila belum dipasang.
    yt_dlp: Option<String>,
    ffmpeg: bool,
}

#[tauri::command]
pub async fn media_status(app: AppHandle) -> Result<ToolsStatus, String> {
    let ffmpeg = ffmpeg_folder(&app).is_ok();
    let Ok(exe) = yt_dlp_exe(&app) else {
        return Ok(ToolsStatus {
            yt_dlp: None,
            ffmpeg,
        });
    };
    let version = tauri::async_runtime::spawn_blocking(move || {
        let mut command = runner::command(&exe);
        command.arg("--version");
        let mut version = String::new();
        runner::run(command, &Default::default(), |line| {
            if version.is_empty() {
                version = line.trim().to_string();
            }
        })
        .map(|_| version)
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(ToolsStatus {
        // Berkas ada tetapi tidak jalan (mis. rusak): dianggap perlu dipasang ulang.
        yt_dlp: version.ok().filter(|v| !v.is_empty()),
        ffmpeg,
    })
}

/// Memasang yang belum ada. `update` = unduh ulang yt-dlp versi terbaru.
#[tauri::command]
pub async fn media_install(
    app: AppHandle,
    update: bool,
    on_progress: Channel<install::Progress>,
    media: State<'_, Media>,
) -> Result<(), String> {
    if media.running.load(Ordering::Relaxed) {
        return Err("Tunggu sampai unduhan selesai.".into());
    }
    if media.installing.swap(true, Ordering::Relaxed) {
        return Err("Pemasangan sedang berjalan.".into());
    }
    media.cancel_install.store(false, Ordering::Relaxed);

    let result = async {
        let folder = tools_folder(&app)?;
        if update || yt_dlp_exe(&app).is_err() {
            install::install_yt_dlp(&folder, &media.cancel_install, &on_progress).await?;
        }
        if ffmpeg_folder(&app).is_err() {
            install::install_ffmpeg(&folder, &media.cancel_install, &on_progress).await?;
        }
        Ok(())
    }
    .await;
    media.installing.store(false, Ordering::Relaxed);
    result
}

#[tauri::command]
pub fn media_cancel_install(media: State<'_, Media>) {
    media.cancel_install.store(true, Ordering::Relaxed);
}

/// Informasi link sebelum diunduh: judul, jenis media, kualitas.
#[tauri::command]
pub async fn media_info(
    app: AppHandle,
    url: String,
    browser: Option<ytdlp::Browser>,
) -> Result<info::Info, String> {
    let exe = yt_dlp_exe(&app)?;
    let args = ytdlp::info_args(&url, browser)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut command = runner::command(&exe);
        command.args(args);
        let mut json = String::new();
        // Slot sendiri: pemeriksaan link boleh berjalan bersamaan dengan unduhan.
        runner::run(command, &Default::default(), |line| json.push_str(line))
            .map_err(|log| ytdlp::error_message(&log))?;
        let value: serde_json::Value = serde_json::from_str(&json)
            .map_err(|_| "Jawaban yt-dlp tidak bisa dibaca.".to_string())?;
        info::summarize(&value)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Mengerjakan semua link: unduh lalu langkah lanjutan, satu per satu.
/// Kemajuannya dikirim lewat `on_event`.
#[tauri::command]
pub async fn media_run(
    app: AppHandle,
    job: pipeline::Job,
    on_event: Channel<pipeline::Event>,
    media: State<'_, Media>,
) -> Result<(), String> {
    pipeline::check(&job)?;
    yt_dlp_exe(&app)?;
    ffmpeg_folder(&app)?;
    if media.installing.load(Ordering::Relaxed) {
        return Err("Tunggu sampai pemasangan selesai.".into());
    }
    if media.running.swap(true, Ordering::Relaxed) {
        return Err("Unduhan lain sedang berjalan.".into());
    }
    media.cancel.store(false, Ordering::Relaxed);

    let result = tauri::async_runtime::spawn_blocking({
        let app = app.clone();
        move || pipeline::run(&app, job, &on_event)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    media.running.store(false, Ordering::Relaxed);
    result
}

/// Menghentikan semua link. Yang sedang berjalan dihentikan, sisanya dilewati.
/// Hapus Latar tidak bisa dihentikan di tengah; berhenti setelah berkas itu.
#[tauri::command]
pub fn media_cancel(app: AppHandle, media: State<'_, Media>) -> Result<(), String> {
    media.cancel.store(true, Ordering::Relaxed);
    process::cancel(&media.slot)?;
    if let Some(tool) = *media.step.lock().unwrap() {
        process::cancel(&super::queue::slot(&app, tool))?;
    }
    Ok(())
}
