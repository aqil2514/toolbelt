mod tools;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            tools::input::clear(app.handle());
            tools::output::clear(app.handle());
            tools::transcribe::clear(app.handle());
            tools::media::clear(app.handle());
            Ok(())
        })
        .manage(tools::upscaler::Running::default())
        .manage(tools::transcribe::Transcriber::default())
        .manage(tools::models::Downloads::default())
        .manage(tools::media::Media::default())
        .manage(tools::queue::Queues::default())
        .invoke_handler(tauri::generate_handler![
            tools::busy::app_busy,
            tools::input::allow_preview,
            tools::input::allow_media,
            tools::input::save_pasted,
            tools::output::save_result,
            tools::output::stage_result,
            tools::upscaler::upscale,
            tools::upscaler::cancel_upscale,
            tools::remove_background::remove_background,
            tools::models::model_ready,
            tools::models::download_model,
            tools::models::cancel_download,
            tools::models::settings::models_info,
            tools::models::settings::set_models_folder,
            tools::models::settings::delete_model,
            tools::models::settings::open_models_folder,
            tools::transcribe::save_audio,
            tools::transcribe::transcribe,
            tools::transcribe::cancel_transcribe,
            tools::transcribe::save_text,
            tools::queue::queue_watch,
            tools::queue::queue_expand,
            tools::queue::queue_add,
            tools::queue::queue_add_audio,
            tools::queue::queue_remove,
            tools::queue::queue_clear,
            tools::queue::queue_start,
            tools::queue::queue_cancel,
            tools::queue::queue_stop,
            tools::media::media_status,
            tools::media::media_install,
            tools::media::media_cancel_install,
            tools::media::media_info,
            tools::media::media_run,
            tools::media::media_cancel,
            tools::pdf::pdf_expand,
            tools::pdf::pdf_info,
            tools::pdf::pdf_merge,
            tools::pdf::pdf_split,
            tools::pdf::pdf_from_images
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
