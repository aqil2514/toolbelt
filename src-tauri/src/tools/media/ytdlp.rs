//! Argumen dan progres yt-dlp. Murni, tanpa Tauri, supaya mudah dites.
//!
//! Pengguna tidak pernah memberi argumen bebas: semua argumen dibangun di sini
//! dari pilihan yang sudah ditentukan. Tidak ada opsi yang melewati DRM
//! (misalnya `--allow-unplayable-formats`); konten DRM ditolak yt-dlp sendiri.

use serde::Deserialize;

/// Browser yang cookie-nya boleh dipakai, hanya bila pengguna memilihnya.
#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Browser {
    Firefox,
    Chrome,
    Edge,
    Brave,
}

impl Browser {
    fn name(self) -> &'static str {
        match self {
            Browser::Firefox => "firefox",
            Browser::Chrome => "chrome",
            Browser::Edge => "edge",
            Browser::Brave => "brave",
        }
    }
}

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum Mode {
    /// Video beserta suaranya, digabung menjadi MP4 bila perlu.
    Video,
    /// Suara saja, diubah menjadi MP3.
    Audio,
    /// Berkas apa adanya (gambar atau media lain yang punya satu format).
    Original,
    /// Gambar yang hanya tersedia sebagai sampul, misalnya pin gambar
    /// Pinterest yang tidak punya format video.
    Thumbnail,
}

/// Tinggi video maksimal yang boleh dipilih.
pub const QUALITIES: [u32; 6] = [2160, 1440, 1080, 720, 480, 360];

#[derive(Deserialize, Clone, Debug)]
pub struct Download {
    pub mode: Mode,
    /// Tinggi video maksimal; `None` = terbaik.
    #[serde(default)]
    pub quality: Option<u32>,
    #[serde(default)]
    pub browser: Option<Browser>,
}

/// Hanya alamat http(s) satu baris yang diterima.
pub fn check_url(url: &str) -> Result<String, String> {
    let url = url.trim();
    let lower = url.to_ascii_lowercase();
    let valid = (lower.starts_with("https://") || lower.starts_with("http://"))
        && url.len() <= 2048
        && !url.chars().any(|c| c.is_whitespace() || c.is_control());
    if valid {
        Ok(url.to_string())
    } else {
        Err("Link harus berupa alamat http:// atau https:// tanpa spasi.".into())
    }
}

/// Opsi yang selalu dipakai: abaikan file konfigurasi pengguna (supaya tidak
/// ada opsi dari luar), satu video saja bila link berisi daftar putar.
fn common(args: &mut Vec<String>, browser: Option<Browser>) {
    args.extend(["--ignore-config", "--no-playlist", "--no-warnings"].map(String::from));
    if let Some(browser) = browser {
        args.extend(["--cookies-from-browser".into(), browser.name().into()]);
    }
}

/// `url` diletakkan setelah `--` supaya tidak pernah dibaca sebagai opsi.
fn finish(args: &mut Vec<String>, url: &str) {
    args.extend(["--".into(), url.into()]);
}

/// Mengambil informasi tanpa mengunduh. Error "tidak ada format" diabaikan
/// supaya pin gambar Pinterest tetap terbaca (gambarnya ada di sampul).
pub fn info_args(url: &str, browser: Option<Browser>) -> Result<Vec<String>, String> {
    let url = check_url(url)?;
    let mut args = Vec::new();
    common(&mut args, browser);
    args.extend(["-J", "--ignore-no-formats-error"].map(String::from));
    finish(&mut args, &url);
    Ok(args)
}

pub const PROGRESS_PREFIX: &str = "[toolbelt]";

pub fn download_args(
    url: &str,
    download: &Download,
    ffmpeg: &str,
    folder: &str,
) -> Result<Vec<String>, String> {
    let url = check_url(url)?;
    if let Some(height) = download.quality
        && !QUALITIES.contains(&height)
    {
        return Err(format!("Kualitas tidak dikenal: {height}p"));
    }

    let mut args = Vec::new();
    common(&mut args, download.browser);
    args.extend(
        [
            "--quiet",
            "--newline",
            "--progress",
            "--progress-template",
            // Byte terunduh / total / perkiraan total; "NA" bila tidak diketahui.
            "download:[toolbelt] %(progress.downloaded_bytes)s/%(progress.total_bytes)s/%(progress.total_bytes_estimate)s",
            "--no-mtime",
            "--ffmpeg-location",
            ffmpeg,
            "-P",
            folder,
            "-o",
            "%(title).80B [%(id)s].%(ext)s",
        ]
        .map(String::from),
    );

    match download.mode {
        Mode::Video => {
            // Resolusi dulu, lalu utamakan MP4/M4A supaya mudah diputar di Windows.
            let sort = match download.quality {
                Some(height) => format!("res:{height},ext:mp4:m4a"),
                None => "res,ext:mp4:m4a".into(),
            };
            args.extend(
                [
                    "-f",
                    "bv*+ba/b",
                    "-S",
                    &sort,
                    "--merge-output-format",
                    "mp4",
                ]
                .map(String::from),
            );
        }
        Mode::Audio => {
            args.extend(
                [
                    "-f",
                    "ba/b",
                    "-x",
                    "--audio-format",
                    "mp3",
                    "--audio-quality",
                    "0",
                ]
                .map(String::from),
            );
        }
        Mode::Original => {}
        Mode::Thumbnail => {
            args.extend(
                [
                    "--ignore-no-formats-error",
                    "--skip-download",
                    "--write-thumbnail",
                ]
                .map(String::from),
            );
        }
    }

    finish(&mut args, &url);
    Ok(args)
}

/// Baris progres: "[toolbelt] 1024/63757/NA" menjadi persen.
pub fn parse_progress(line: &str) -> Option<f32> {
    let rest = line.trim().strip_prefix(PROGRESS_PREFIX)?.trim();
    let mut parts = rest.split('/');
    let done: f64 = parts.next()?.parse().ok()?;
    let total = parts.next()?.parse::<f64>().ok();
    let estimate = parts.next().and_then(|e| e.parse::<f64>().ok());
    let total = total.or(estimate).filter(|t| *t > 0.0)?;
    Some((done / total * 100.0).clamp(0.0, 100.0) as f32)
}

/// Pesan error yt-dlp yang paling berguna untuk pengguna.
pub fn error_message(log: &str) -> String {
    let line = log
        .lines()
        .rev()
        .map(str::trim)
        .find(|l| l.starts_with("ERROR:"))
        .or_else(|| log.lines().rev().map(str::trim).find(|l| !l.is_empty()))
        .unwrap_or("yt-dlp gagal tanpa keterangan.");
    let message = line.trim_start_matches("ERROR:").trim();
    let lower = message.to_ascii_lowercase();
    if lower.contains("drm") {
        return "Konten ini dilindungi DRM, jadi tidak bisa diunduh.".into();
    }
    if lower.contains("unsupported url") {
        return "Situs atau link ini belum didukung yt-dlp.".into();
    }
    if lower.contains("could not copy") && lower.contains("cookie") {
        return "Cookie browser tidak bisa dibaca. Tutup browser itu dulu, atau pilih Firefox."
            .into();
    }
    message.chars().take(300).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn download(mode: Mode) -> Download {
        Download {
            mode,
            quality: None,
            browser: None,
        }
    }

    #[test]
    fn accepts_only_http_links() {
        assert!(check_url(" https://www.pinterest.com/pin/1/ ").is_ok());
        assert!(check_url("http://a.b/c").is_ok());
        for bad in [
            "--exec calc",
            "file:///C:/a.mp4",
            "https://a.b/c d",
            "ftp://x",
            "",
        ] {
            assert!(check_url(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn url_always_comes_after_double_dash() {
        let args = download_args("https://a.b/-x", &download(Mode::Video), "f", "o").unwrap();
        assert_eq!(args[args.len() - 2..], ["--", "https://a.b/-x"]);
        let info = info_args("https://a.b/c", None).unwrap();
        assert_eq!(info[info.len() - 2..], ["--", "https://a.b/c"]);
        assert!(info.contains(&"--ignore-config".to_string()));
    }

    #[test]
    fn builds_each_mode() {
        let video = download_args("https://a.b", &download(Mode::Video), "f", "o").unwrap();
        assert!(video.windows(2).any(|w| w == ["-S", "res,ext:mp4:m4a"]));

        let capped = Download {
            quality: Some(720),
            ..download(Mode::Video)
        };
        let capped = download_args("https://a.b", &capped, "f", "o").unwrap();
        assert!(
            capped
                .windows(2)
                .any(|w| w == ["-S", "res:720,ext:mp4:m4a"])
        );

        let audio = download_args("https://a.b", &download(Mode::Audio), "f", "o").unwrap();
        assert!(audio.windows(2).any(|w| w == ["--audio-format", "mp3"]));

        let cover = download_args("https://a.b", &download(Mode::Thumbnail), "f", "o").unwrap();
        assert!(cover.contains(&"--write-thumbnail".to_string()));
        assert!(cover.contains(&"--skip-download".to_string()));
    }

    #[test]
    fn rejects_unknown_quality() {
        let odd = Download {
            quality: Some(999),
            ..download(Mode::Video)
        };
        assert!(download_args("https://a.b", &odd, "f", "o").is_err());
    }

    #[test]
    fn passes_browser_only_when_chosen() {
        let plain = download_args("https://a.b", &download(Mode::Original), "f", "o").unwrap();
        assert!(!plain.contains(&"--cookies-from-browser".to_string()));
        let with = Download {
            browser: Some(Browser::Firefox),
            ..download(Mode::Original)
        };
        let with = download_args("https://a.b", &with, "f", "o").unwrap();
        assert!(
            with.windows(2)
                .any(|w| w == ["--cookies-from-browser", "firefox"])
        );
    }

    #[test]
    fn reads_progress() {
        assert_eq!(parse_progress("[toolbelt] 50/100/NA"), Some(50.0));
        assert_eq!(parse_progress("[toolbelt] 50/NA/200"), Some(25.0));
        assert_eq!(parse_progress("[toolbelt] 50/NA/NA"), None);
        assert_eq!(parse_progress("[download] 50%"), None);
    }

    #[test]
    fn explains_errors() {
        assert_eq!(
            error_message("x\nERROR: [Netflix] abc: This video is DRM protected\n"),
            "Konten ini dilindungi DRM, jadi tidak bisa diunduh."
        );
        assert_eq!(error_message("ERROR: boom\n\n"), "boom");
        assert_eq!(error_message(""), "yt-dlp gagal tanpa keterangan.");
    }

    /// Menjalankan yt-dlp sungguhan. Isi YT_DLP_EXE, FFMPEG_DIR, dan
    /// MEDIA_URL (link video), lalu: cargo test -- --ignored runs_real_yt_dlp
    #[test]
    #[ignore]
    fn runs_real_yt_dlp() {
        use crate::tools::media::runner;
        let exe = std::env::var("YT_DLP_EXE").expect("YT_DLP_EXE belum diisi");
        let ffmpeg = std::env::var("FFMPEG_DIR").expect("FFMPEG_DIR belum diisi");
        let url = std::env::var("MEDIA_URL").expect("MEDIA_URL belum diisi");
        for (mode, ext) in [(Mode::Video, "mp4"), (Mode::Audio, "mp3")] {
            let folder = std::env::temp_dir().join(format!("toolbelt-ytdlp-{ext}"));
            let _ = std::fs::remove_dir_all(&folder);
            let args =
                download_args(&url, &download(mode), &ffmpeg, &folder.to_string_lossy()).unwrap();
            let mut command = runner::command(std::path::Path::new(&exe));
            command.args(args);
            let mut progress = Vec::new();
            runner::run(command, &Default::default(), |line| {
                progress.extend(parse_progress(line))
            })
            .unwrap();
            assert_eq!(progress.last(), Some(&100.0), "{mode:?}");
            let files: Vec<_> = std::fs::read_dir(&folder)
                .unwrap()
                .map(|e| e.unwrap().path())
                .collect();
            assert_eq!(files.len(), 1, "{files:?}");
            assert_eq!(files[0].extension().unwrap(), ext);
        }
    }
}
