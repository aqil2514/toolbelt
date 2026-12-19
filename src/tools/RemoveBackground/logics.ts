import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";

export type Rgb = [number, number, number];

export const BACKGROUNDS: { value: string; label: string; color: Rgb | null }[] =
  [
    { value: "red", label: "Merah", color: [219, 21, 20] },
    { value: "blue", label: "Biru", color: [0, 144, 255] },
    { value: "white", label: "Putih", color: [255, 255, 255] },
    { value: "transparent", label: "Transparan", color: null },
  ];

export const MODES = [
  { value: "portrait", label: "Foto orang" },
  { value: "general", label: "Objek umum" },
  { value: "solid", label: "Latar polos" },
];

export const TOLERANCES = [
  { value: "10", label: "Rendah" },
  { value: "25", label: "Sedang" },
  { value: "45", label: "Tinggi" },
];

export function useRemoveBackground() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState(MODES[0].value);
  const [tolerance, setTolerance] = useState(TOLERANCES[1].value);
  const [background, setBackground] = useState(BACKGROUNDS[0].value);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  async function process() {
    setResult("");
    setError("");

    const color = BACKGROUNDS.find((b) => b.value === background)!.color;

    // Latar transparan hanya bisa disimpan sebagai PNG.
    const output = await save({
      defaultPath: input.replace(/\.[^.\\/]+$/, "") + `-${background}.png`,
      filters: [
        { name: "Gambar", extensions: color ? ["png", "jpg"] : ["png"] },
      ],
    });
    if (!output) return;
    if (output === input) {
      setError("File hasil tidak boleh sama dengan file asal.");
      return;
    }

    setBusy(true);
    try {
      setResult(
        await invoke<string>("remove_background", {
          input,
          output,
          color,
          mode,
          tolerance: Number(tolerance),
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    input,
    pickInput,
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
