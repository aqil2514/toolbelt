use std::{
    process::Child,
    sync::{Arc, Mutex},
};

use tauri::{AppHandle, State, ipc::Channel};

use super::output;

mod build_args;
mod parse_progress;
mod run;

use build_args::build_args;
use run::run_upscale;

#[derive(Default)]
pub struct Running(Arc<Mutex<Option<Child>>>);

// Tauri menaruh sidecar di folder yang sama dengan aplikasi, baik saat dev
// maupun setelah diinstall. Folder models juga ada di sana.
fn bundled_exe() -> Result<String, String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe = app.with_file_name("realesrgan-ncnn-vulkan.exe");
    Ok(exe.to_string_lossy().into_owned())
}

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
    let output = output::temp_output(&app, &input)?.display().to_string();
    let args = build_args(&input, &output, &model, scale)?;

    let exe = bundled_exe()?;
    let slot = running.0.clone();

    run_upscale(exe, args, output, slot, on_progress).await
}

#[tauri::command]
pub fn cancel_upscale(running: State<'_, Running>) -> Result<(), String> {
    if let Some(mut child) = running.0.lock().unwrap().take() {
        child.kill().map_err(|e| e.to_string())?;
        child.wait().map_err(|e| e.to_string())?;
    };

    Ok(())
}
