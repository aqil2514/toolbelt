use std::{
    process::Child,
    sync::{Arc, Mutex},
};

use tauri::{State, ipc::Channel};

mod build_args;
mod parse_progress;
mod run;

use build_args::build_args;
use run::run_upscale;

#[derive(Default)]
pub struct Running(Arc<Mutex<Option<Child>>>);

#[tauri::command]
pub async fn upscale(
    exe: String,
    input: String,
    output: String,
    model: String,
    on_progress: Channel<f32>,
    running: State<'_, Running>,
) -> Result<String, String> {
    let args = build_args(&input, &output, &model)?;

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
