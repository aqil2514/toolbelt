import { useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { useModel } from "@/components/use-model";
import { useTab } from "@/tabs/context";
import {
  CameraIcon,
  PaletteIcon,
  SignalHighIcon,
  SignalLowIcon,
  SignalMediumIcon,
  ZapIcon,
} from "lucide-react";

export const MODELS = [
  { value: "realesrgan-x4plus", label: "Foto", icon: CameraIcon },
  { value: "realesrgan-x4plus-anime", label: "Ilustrasi", icon: PaletteIcon },
  { value: "realesr-animevideov3", label: "Anime cepat", icon: ZapIcon },
];

export const SCALES = [
  { value: "2", label: "2x", icon: SignalLowIcon },
  { value: "3", label: "3x", icon: SignalMediumIcon },
  { value: "4", label: "4x", icon: SignalHighIcon },
];

/** Model lain hanya bisa 4x. */
export const SCALABLE_MODEL = "realesr-animevideov3";

export function useUpscale() {
  const [input, setInput] = useState(useTab().file ?? "");
  const [model, setModel] = useState(MODELS[0].value);
  const [scale, setScale] = useState("4");
  const weights = useModel("realesrgan");
  const [result, setResult] = useState<{
    path: string;
    scale: number;
    seconds: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  function selectInput(path: string) {
    setInput(path);
    setResult(null);
    setError("");
  }

  async function upscale() {
    setResult(null);
    setError("");
    setProgress(0);

    const onProgress = new Channel<number>();
    onProgress.onmessage = setProgress;

    const factor = model === SCALABLE_MODEL ? Number(scale) : 4;

    setBusy(true);
    const start = Date.now();
    try {
      const path = await invoke<string>("upscale", {
        input,
        model,
        scale: factor,
        onProgress,
      });
      setResult({ path, scale: factor, seconds: (Date.now() - start) / 1000 });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    weights,
    setModel,
    scale,
    setScale,
    result,
    error,
    busy,
    progress,
    selectInput,
    upscale,
    input,
    model,
  };
}
