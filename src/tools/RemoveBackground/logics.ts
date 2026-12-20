import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useModel } from "@/components/use-model";
import { useTab } from "@/tabs/context";
import { TRANSPARENT } from "@/components/color-field";
import {
  PackageIcon,
  PaintBucketIcon,
  SignalHighIcon,
  SignalLowIcon,
  SignalMediumIcon,
  SparklesIcon,
  UserRoundIcon,
} from "lucide-react";

export type Rgb = [number, number, number];

export const SWATCHES = [
  { value: "#db1514", label: "Merah" },
  { value: "#0090ff", label: "Biru" },
  { value: "#ffffff", label: "Putih" },
  { value: TRANSPARENT, label: "Transparan" },
];

export const MODES = [
  { value: "portrait", label: "Foto orang", icon: UserRoundIcon },
  { value: "general", label: "Objek umum", icon: PackageIcon },
  { value: "anime", label: "Anime", icon: SparklesIcon },
  { value: "solid", label: "Latar polos", icon: PaintBucketIcon },
];

export const TOLERANCES = [
  { value: "10", label: "Rendah", icon: SignalLowIcon },
  { value: "25", label: "Sedang", icon: SignalMediumIcon },
  { value: "45", label: "Tinggi", icon: SignalHighIcon },
];

export function toRgb(hex: string): Rgb {
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

/** Akhiran nama file, mis. "merah", "transparan", atau "1a2b3c". */
export function suffixOf(background: string) {
  const swatch = SWATCHES.find((s) => s.value === background);
  return swatch ? swatch.label.toLowerCase() : background.slice(1);
}

export function useRemoveBackground() {
  const [input, setInput] = useState(useTab().file ?? "");
  const [mode, setMode] = useState(MODES[0].value);
  const [tolerance, setTolerance] = useState(TOLERANCES[1].value);
  const [background, setBackground] = useState(SWATCHES[0].value);
  const [result, setResult] = useState<{
    path: string;
    suffix: string;
    color: Rgb | null;
    seconds: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const modnet = useModel("modnet");
  const isnet = useModel("isnet");
  const isnetAnime = useModel("isnet-anime");
  // Latar polos dihitung dari warna, tanpa model.
  const weights =
    { portrait: modnet, general: isnet, anime: isnetAnime }[mode] ?? null;

  function selectInput(path: string) {
    setInput(path);
    setResult(null);
    setError("");
  }

  async function process() {
    setResult(null);
    setError("");

    const color = background === TRANSPARENT ? null : toRgb(background);

    setBusy(true);
    const start = Date.now();
    try {
      const path = await invoke<string>("remove_background", {
        input,
        color,
        mode,
        tolerance: Number(tolerance),
      });
      setResult({
        path,
        suffix: suffixOf(background),
        color,
        seconds: (Date.now() - start) / 1000,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    weights,
    input,
    selectInput,
    mode,
    setMode,
    tolerance,
    setTolerance,
    background,
    setBackground,
    process,
    busy,
    result,
    error,
  };
}
