// Real-ESRGAN mengikuti format angka Windows: "25.00%" atau "25,00%"
pub fn parse_progress(line: &str) -> Option<f32> {
    line.trim()
        .strip_suffix('%')?
        .replace(',', ".")
        .parse()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn read_percentage() {
        assert_eq!(parse_progress("25.00%\r"), Some(25.0));
        assert_eq!(parse_progress("25,00%\r"), Some(25.0));
        assert_eq!(parse_progress("gagal memuat model"), None);
    }
}
