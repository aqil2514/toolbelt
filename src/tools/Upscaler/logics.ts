import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { Channel, invoke } from "@tauri-apps/api/core";

export const MODELS = [
  { value: "realesrgan-x4plus", label: "Foto (paling lambat)" },
  { value: "realesrgan-x4plus-anime", label: "Ilustrasi / anime" },
  { value: "realesr-animevideov3", label: "Anime (paling cepat)" },
];

const EXE_KEY = "realesrgan-exe";

export function useUpscale() {
  const [exe, setExe] = useState(() => localStorage.getItem(EXE_KEY) ?? "");
  const [input, setInput] = useState("");
  const [model, setModel] = useState(MODELS[0].value);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function pickExe() {
    const path = await open({
      filters: [{ name: "Program", extensions: ["exe"] }],
    });
    if (path) {
      setExe(path);
      localStorage.setItem(EXE_KEY, path);
    }
  }

  async function pickInput() {
    const path = await open({
      filters: [{ name: "Gambar", extensions: ["jpg", "jpeg", "png", "webp"] }],
    });
    if (path) {
      setInput(path);
      setResult("");
      setError("");
    }
  }

  async function upscale() {
    setResult("");
    setError("");
    setProgress(0);

    const onProgress = new Channel<number>();
    onProgress.onmessage = setProgress;

    onProgress.onmessage = (percent) => {
      console.log("progress:", percent);
      setProgress(percent);
    };

    const output = await save({
      defaultPath: input.replace(/\.[^.\\/]+$/, "") + "-4x.png",
      filters: [{ name: "Gambar", extensions: ["png", "jpg", "webp"] }],
    });
    if (!output) return;
    if (output === input) {
      setError("File hasil tidak boleh sama dengan file asal.");
      return;
    }

    setBusy(true);
    try {
      setResult(
        await invoke<string>("upscale", {
          exe,
          input,
          output,
          model,
          onProgress,
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    setModel,
    result,
    error,
    busy,
    progress,
    pickExe,
    pickInput,
    upscale,
    exe,
    input,
    model,
  };
}
