const MODELS: [&str; 3] = [
    "realesrgan-x4plus",
    "realesrgan-x4plus-anime",
    "realesr-animevideov3",
];

pub fn build_args(input: &str, output: &str, model: &str) -> Result<Vec<String>, String> {
    if !MODELS.contains(&model) {
        return Err(format!("Model tidak dikenal: {model}"));
    }

    Ok(["-i", input, "-o", output, "-n", model]
        .map(String::from)
        .to_vec())
}
