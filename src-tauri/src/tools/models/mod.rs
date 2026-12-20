//! Model disimpan di folder data aplikasi dan diunduh saat pertama dibutuhkan,
//! supaya installer tetap kecil.

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use tauri::{AppHandle, State, ipc::Channel};

pub mod catalog;
mod download;
pub mod settings;

pub use settings::folder;

/// Tanda batal per model yang sedang diunduh.
#[derive(Default)]
pub struct Downloads(Mutex<HashMap<&'static str, Arc<AtomicBool>>>);

impl Downloads {
    /// Ada model yang sedang diunduh.
    pub fn busy(&self) -> bool {
        !self.0.lock().unwrap().is_empty()
    }
}

/// Path file atau folder model, baik sudah diunduh maupun belum.
pub fn path(app: &AppHandle, model: &catalog::Model) -> Result<PathBuf, String> {
    Ok(folder(app)?.join(model.name()))
}

#[tauri::command]
pub fn model_ready(app: AppHandle, id: String) -> Result<bool, String> {
    Ok(path(&app, catalog::find(&id)?)?.exists())
}

#[tauri::command]
pub async fn download_model(
    app: AppHandle,
    id: String,
    on_progress: Channel<f32>,
    downloads: State<'_, Downloads>,
) -> Result<(), String> {
    let model = catalog::find(&id)?;
    let cancelled = Arc::new(AtomicBool::new(false));
    {
        let mut running = downloads.0.lock().unwrap();
        if running.contains_key(model.id) {
            return Err("Model ini sedang diunduh.".into());
        }
        running.insert(model.id, cancelled.clone());
    }
    let result = match folder(&app) {
        Ok(folder) => download::download(model, &folder, &cancelled, on_progress).await,
        Err(e) => Err(e),
    };
    downloads.0.lock().unwrap().remove(model.id);
    result
}

#[tauri::command]
pub fn cancel_download(id: String, downloads: State<'_, Downloads>) {
    if let Some(cancelled) = downloads.0.lock().unwrap().get(id.as_str()) {
        cancelled.store(true, Ordering::Relaxed);
    }
}
