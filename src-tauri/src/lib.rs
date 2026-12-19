mod tools;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            tools::input::clear(app.handle());
            tools::output::clear(app.handle());
            Ok(())
        })
        .manage(tools::upscaler::Running::default())
        .invoke_handler(tauri::generate_handler![
            tools::input::allow_preview,
            tools::input::save_pasted,
            tools::output::save_result,
            tools::upscaler::upscale,
            tools::upscaler::cancel_upscale,
            tools::remove_background::remove_background
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
