//! Argumen dan progres whisper-cli.

const LANGUAGES: [&str; 3] = ["id", "en", "auto"];

/// Hasilnya ditulis ke `<output>.txt` dan `<output>.srt`.
pub fn build_args(
    model: &str,
    input: &str,
    output: &str,
    language: &str,
) -> Result<Vec<String>, String> {
    if !LANGUAGES.contains(&language) {
        return Err(format!("Bahasa tidak dikenal: {language}"));
    }

    Ok([
        "-m", model, "-f", input, "-of", output, "-l", language, "-otxt", "-osrt", "-pp",
    ]
    .map(String::from)
    .to_vec())
}

// Bentuknya: "whisper_print_progress_callback: progress =  45%"
pub fn parse_progress(line: &str) -> Option<f32> {
    line.split_once("progress =")?
        .1
        .trim()
        .strip_suffix('%')?
        .trim()
        .parse()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_progress_line() {
        let line = "whisper_print_progress_callback: progress =   5%\r";
        assert_eq!(parse_progress(line), Some(5.0));
        assert_eq!(parse_progress("whisper_init_from_file: loading"), None);
    }

    #[test]
    fn rejects_unknown_language() {
        assert!(build_args("m", "a.wav", "o", "xx").is_err());
        assert!(build_args("m", "a.wav", "o", "id").is_ok());
    }
}
