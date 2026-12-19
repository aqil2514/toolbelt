use std::{
    io::{BufRead, BufReader},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
};

use tauri::ipc::Channel;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

use crate::tools::upscaler::parse_progress::parse_progress;

pub async fn run_upscale(
    exe: String,
    args: Vec<String>,
    output: String,
    slot: Arc<Mutex<Option<Child>>>,
    on_progress: Channel<f32>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut command = Command::new(exe);
        command.args(args).stderr(Stdio::piped());

        // cegah jendela konsol muncul di build rilis
        #[cfg(windows)]
        command.creation_flags(CREATE_NO_WINDOW);

        let mut child = command.spawn().map_err(|e| e.to_string())?;

        let mut log = String::new();
        let stderr = BufReader::new(child.stderr.take().expect("stderr sudah di-pipe"));
        *slot.lock().unwrap() = Some(child);

        for bytes in stderr.split(b'\n') {
            let bytes = bytes.map_err(|e| e.to_string())?;
            let line = String::from_utf8_lossy(&bytes);
            match parse_progress(&line) {
                Some(percent) => {
                    let _ = on_progress.send(percent);
                }
                None => log.push_str(&line),
            }
        }

        let Some(mut child) = slot.lock().unwrap().take() else {
            return Err("Dibatalkan".to_string());
        };

        let status = child.wait().map_err(|e| e.to_string())?;

        if status.success() {
            Ok(output)
        } else {
            Err(log)
        }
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

        let args = build_args(&input, &output, model, 4).unwrap();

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
