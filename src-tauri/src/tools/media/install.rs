//! Memasang yt-dlp dan ffmpeg saat pertama dibutuhkan, dari rilis resmi di
//! GitHub. Tiap berkas dicek dengan daftar SHA-256 dari rilis yang sama.
//!
//! - yt-dlp: `yt-dlp.exe` dan `SHA2-256SUMS` dari rilis terbaru yt-dlp/yt-dlp.
//! - ffmpeg: build LGPL "shared" dari BtbN/FFmpeg-Builds (rilis `latest`),
//!   versi rilis terbaru yang ada di `checksums.sha256`. Build LGPL dipilih
//!   supaya lisensinya tidak menurun ke aplikasi.

use std::{
    fs::{self, File},
    io::Write,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::ipc::Channel;

use super::proses::CANCELLED;

const YT_DLP: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/";
const FFMPEG: &str = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/";

pub const YT_DLP_EXE: &str = "yt-dlp.exe";
pub const FFMPEG_DIR: &str = "ffmpeg";

#[derive(Serialize, Clone)]
pub struct Progress {
    /// "yt-dlp" atau "ffmpeg".
    part: &'static str,
    percent: f32,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())
}

fn failed(e: reqwest::Error) -> String {
    format!("Unduhan gagal: {e}")
}

async fn text(client: &reqwest::Client, url: &str) -> Result<String, String> {
    client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(failed)?
        .text()
        .await
        .map_err(failed)
}

/// SHA-256 untuk `name` di daftar berformat `sha256sum`.
pub fn checksum_for(list: &str, name: &str) -> Option<String> {
    list.lines().find_map(|line| {
        let (hash, file) = line.trim().split_once(char::is_whitespace)?;
        (file.trim().trim_start_matches('*') == name && hash.len() == 64)
            .then(|| hash.to_ascii_lowercase())
    })
}

/// Build ffmpeg LGPL shared Windows 64-bit dengan nomor versi tertinggi,
/// misalnya "ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip".
pub fn pick_ffmpeg(list: &str) -> Option<String> {
    let version = |name: &str| -> Option<Vec<u32>> {
        let rest = name.strip_prefix("ffmpeg-n")?;
        let (version, tail) = rest.split_once("-latest-win64-lgpl-shared-")?;
        (tail == format!("{version}.zip")).then(|| {
            version
                .split('.')
                .map(|p| p.parse().ok())
                .collect::<Option<Vec<u32>>>()
        })?
    };
    list.lines()
        .filter_map(|line| line.split_whitespace().nth(1))
        .filter_map(|name| Some((version(name)?, name.to_string())))
        .max_by(|a, b| a.0.cmp(&b.0))
        .map(|(_, name)| name)
}

/// Mengunduh `url` ke `destination`, gagal bila SHA-256 tidak sama.
async fn fetch(
    client: &reqwest::Client,
    url: &str,
    sha256: &str,
    destination: &Path,
    cancelled: &AtomicBool,
    mut on_progress: impl FnMut(f32),
) -> Result<(), String> {
    let mut response = client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(failed)?;
    let total = response.content_length().filter(|t| *t > 0);

    let mut file = File::create(destination).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut received = 0u64;
    let mut reported = 0u64;
    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        if cancelled.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        hasher.update(&chunk);
        received += chunk.len() as u64;
        if let Some(total) = total {
            let percent = received * 100 / total;
            if percent > reported {
                reported = percent;
                on_progress(percent.min(100) as f32);
            }
        }
    }
    let digest: String = hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if digest != sha256 {
        return Err("Unduhan rusak atau tidak cocok dengan checksum resminya. Coba lagi.".into());
    }
    Ok(())
}

/// Memasang atau memperbarui yt-dlp.exe di `folder`.
pub async fn install_yt_dlp(
    folder: &Path,
    cancelled: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<(), String> {
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let client = client()?;
    let sums = text(&client, &format!("{YT_DLP}SHA2-256SUMS")).await?;
    let sha = checksum_for(&sums, YT_DLP_EXE).ok_or("Checksum yt-dlp tidak ditemukan.")?;

    let part = folder.join("yt-dlp.exe.part");
    let result = fetch(
        &client,
        &format!("{YT_DLP}{YT_DLP_EXE}"),
        &sha,
        &part,
        cancelled,
        |percent| {
            let _ = progress.send(Progress {
                part: "yt-dlp",
                percent,
            });
        },
    )
    .await
    .and_then(|()| fs::rename(&part, folder.join(YT_DLP_EXE)).map_err(|e| e.to_string()));
    let _ = fs::remove_file(&part);
    result
}

/// Memasang ffmpeg ke `folder/ffmpeg`: isi folder `bin/` di zip, tanpa ffplay.
pub async fn install_ffmpeg(
    folder: &Path,
    cancelled: &AtomicBool,
    progress: &Channel<Progress>,
) -> Result<(), String> {
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let client = client()?;
    let sums = text(&client, &format!("{FFMPEG}checksums.sha256")).await?;
    let name = pick_ffmpeg(&sums).ok_or("Build ffmpeg LGPL tidak ditemukan di rilis terbaru.")?;
    let sha = checksum_for(&sums, &name).ok_or("Checksum ffmpeg tidak ditemukan.")?;

    let part = folder.join("ffmpeg.zip.part");
    let result = match fetch(
        &client,
        &format!("{FFMPEG}{name}"),
        &sha,
        &part,
        cancelled,
        |percent| {
            let _ = progress.send(Progress {
                part: "ffmpeg",
                percent,
            });
        },
    )
    .await
    {
        Ok(()) => unpack_ffmpeg(&part, &folder.join(FFMPEG_DIR)),
        Err(e) => Err(e),
    };
    let _ = fs::remove_file(&part);
    result
}

fn unpack_ffmpeg(archive: &Path, destination: &Path) -> Result<(), String> {
    let error = |e: &dyn std::fmt::Display| format!("Gagal membongkar ffmpeg: {e}");
    let mut zip =
        zip::ZipArchive::new(File::open(archive).map_err(|e| error(&e))?).map_err(|e| error(&e))?;

    // Dibongkar ke folder sementara dulu supaya tidak pernah setengah jadi.
    let temp = destination.with_extension("tmp");
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|e| error(&e))?;
    let mut copied = Vec::new();

    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|e| error(&e))?;
        // enclosed_name menolak path yang mencoba keluar dari folder tujuan.
        let Some(path) = entry.enclosed_name() else {
            continue;
        };
        let in_bin = path
            .parent()
            .and_then(|p| p.file_name())
            .is_some_and(|n| n == "bin");
        let Some(name) = path.file_name().map(|n| n.to_string_lossy().into_owned()) else {
            continue;
        };
        let wanted = name.ends_with(".exe") || name.ends_with(".dll");
        if !entry.is_file() || !in_bin || !wanted || name == "ffplay.exe" {
            continue;
        }
        let mut output = File::create(temp.join(&name)).map_err(|e| error(&e))?;
        std::io::copy(&mut entry, &mut output).map_err(|e| error(&e))?;
        copied.push(name);
    }
    if !copied.iter().any(|n| n == "ffmpeg.exe") {
        let _ = fs::remove_dir_all(&temp);
        return Err(error(&"ffmpeg.exe tidak ada di arsip"));
    }

    let _ = fs::remove_dir_all(destination);
    fs::rename(&temp, destination).map_err(|e| error(&e))
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::SimpleFileOptions;

    const SUMS: &str = "\
53316b7484f732b453ab1460ea7bd6ba5accfed1448c5c320e823f794f92c9df  ffmpeg-master-latest-win64-lgpl-shared.zip
57debb6c20f70bc884c2167a2b2a0ece861ec5baef7b27d4d0a7770444523a05  ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip
1b24c64741dd4f76ce11d1bb9fd21813ce9a90de6f0cf4c2b35dc5e28290a1b8  ffmpeg-n9.1-latest-win64-gpl-shared-9.1.zip
8fd39d812aed3cf0da7af52c3de81ca9179005166c797729d3afe9681c4f59c0  ffmpeg-n7.10-latest-win64-lgpl-shared-7.10.zip
";

    #[test]
    fn picks_newest_lgpl_shared_release() {
        // 8.1 lebih baru dari 7.10; master dan build GPL tidak dipilih.
        assert_eq!(
            pick_ffmpeg(SUMS).as_deref(),
            Some("ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip")
        );
    }

    #[test]
    fn finds_checksum_by_exact_name() {
        let list = "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6  yt-dlp.exe\n\
                    297e4b4e86a1b7fe35c154b1391e99bca7e3025b7dd96afa9fca794389acc863  yt-dlp_x86.exe\n";
        assert_eq!(
            checksum_for(list, "yt-dlp.exe").as_deref(),
            Some("4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6")
        );
        assert_eq!(checksum_for(list, "yt-dlp"), None);
    }

    #[test]
    fn unpacks_only_bin_without_ffplay() {
        let folder = std::env::temp_dir().join(format!("toolbelt-ffmpeg-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        let archive = folder.join("a.zip");
        let mut zip = zip::ZipWriter::new(File::create(&archive).unwrap());
        for name in [
            "ff/bin/ffmpeg.exe",
            "ff/bin/ffprobe.exe",
            "ff/bin/avcodec-62.dll",
            "ff/bin/ffplay.exe",
            "ff/doc/ffmpeg.html",
            "ff/LICENSE.txt",
            "../keluar.exe",
        ] {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"isi").unwrap();
        }
        zip.finish().unwrap();

        let destination = folder.join("ffmpeg");
        unpack_ffmpeg(&archive, &destination).unwrap();
        let mut names: Vec<_> = fs::read_dir(&destination)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        assert_eq!(names, ["avcodec-62.dll", "ffmpeg.exe", "ffprobe.exe"]);
        fs::remove_dir_all(folder).unwrap();
    }

    // Butuh internet (±105 MB): cargo test -- --ignored installs_from_github
    #[test]
    #[ignore]
    fn installs_from_github() {
        let folder = std::env::temp_dir().join("toolbelt-test-pengunduh");
        let _ = fs::remove_dir_all(&folder);
        let channel = Channel::new(|_| Ok(()));
        let cancelled = AtomicBool::new(false);
        tauri::async_runtime::block_on(async {
            install_yt_dlp(&folder, &cancelled, &channel).await.unwrap();
            install_ffmpeg(&folder, &cancelled, &channel).await.unwrap();
        });
        assert!(folder.join(YT_DLP_EXE).is_file());
        assert!(folder.join(FFMPEG_DIR).join("ffmpeg.exe").is_file());
    }
}
