const MODELS: [&str; 3] = [
    "realesrgan-x4plus",
    "realesrgan-x4plus-anime",
    "realesr-animevideov3",
];

// Hanya model ini yang punya file bobot untuk 2x dan 3x.
const SCALABLE_MODEL: &str = "realesr-animevideov3";

pub fn build_args(
    models: &str,
    input: &str,
    output: &str,
    model: &str,
    scale: u8,
) -> Result<Vec<String>, String> {
    if !MODELS.contains(&model) {
        return Err(format!("Model tidak dikenal: {model}"));
    }
    let supported = scale == 4 || (model == SCALABLE_MODEL && (scale == 2 || scale == 3));
    if !supported {
        return Err(format!("Model {model} tidak mendukung skala {scale}x"));
    }

    let scale = scale.to_string();
    Ok([
        "-m", models, "-i", input, "-o", output, "-n", model, "-s", &scale,
    ]
    .map(String::from)
    .to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn passes_the_scale() {
        let args = build_args("m", "a.png", "b.png", SCALABLE_MODEL, 2).unwrap();
        assert_eq!(args[args.len() - 2..], ["-s", "2"]);
    }

    #[test]
    fn rejects_unsupported_scale() {
        assert!(build_args("m", "a.png", "b.png", "realesrgan-x4plus", 2).is_err());
        assert!(build_args("m", "a.png", "b.png", SCALABLE_MODEL, 5).is_err());
    }
}
