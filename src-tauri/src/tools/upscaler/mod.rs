use tauri::{AppHandle, State, ipc::Channel};

use super::{models, output, process};

pub(crate) mod build_args;
pub(crate) mod parse_progress;
mod run;

use build_args::build_args;
use run::run_upscale;

#[derive(Default)]
pub struct Running(pub(crate) process::Slot);

/// Hasilnya PNG sementara; path-nya dikembalikan untuk pratinjau.
#[tauri::command]
pub async fn upscale(
    app: AppHandle,
    input: String,
    model: String,
    scale: u8,
    on_progress: Channel<f32>,
    running: State<'_, Running>,
) -> Result<String, String> {
    // Dipakai juga oleh Pas Foto; hanya boleh satu proses sekaligus.
    if running.0.lock().unwrap().is_some() {
        return Err("Upscaler sedang dipakai. Tunggu sampai selesai.".into());
    }
    let output = output::temp_output(&app, &input)?.display().to_string();
    let models = models::path(&app, &models::catalog::REALESRGAN)?
        .display()
        .to_string();
    let args = build_args(&models, &input, &output, &model, scale)?;

    let exe = process::sidecar("realesrgan-ncnn-vulkan.exe")?;
    let slot = running.0.clone();

    run_upscale(exe, args, output, slot, on_progress).await
}

#[tauri::command]
pub fn cancel_upscale(running: State<'_, Running>) -> Result<(), String> {
    process::cancel(&running.0)
}
