use tauri::ipc::Channel;

use crate::tools::{process, upscaler::parse_progress::parse_progress};

pub async fn run_upscale(
    exe: String,
    args: Vec<String>,
    output: String,
    slot: process::Slot,
    on_progress: Channel<f32>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        process::run(exe, args, slot, parse_progress, on_progress).map(|()| output)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use crate::tools::upscaler::build_args::build_args;

    use super::*;

    #[test]
    fn test_input() {
        let exe = std::env::var("REALESRGAN_EXE").expect("REALESRGAN_EXE belum diisi");
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/tests");
        let input = format!("{dir}/realesrgan-input.jpg");
        let output = format!("{dir}/realesrgan-output.jpg");
        let model = "realesr-animevideov3";
        let channel = tauri::ipc::Channel::new(|_| Ok(()));
        // Folder models ada di sebelah exe yang diuji.
        let models = std::path::Path::new(&exe).with_file_name("models");

        let args = build_args(&models.to_string_lossy(), &input, &output, model, 4).unwrap();

        let result = tauri::async_runtime::block_on(run_upscale(
            exe,
            args,
            output.clone(),
            Default::default(),
            channel,
        ));

        assert!(result.is_ok(), "{result:?}");
        assert!(std::path::Path::new(&output).exists());
    }
}
