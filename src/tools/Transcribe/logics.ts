import { useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { GlobeIcon, LanguagesIcon, SparklesIcon } from "lucide-react";
import { toWav } from "./audio";
import { useModel } from "@/components/use-model";
import { useTab } from "@/tabs/context";

export const LANGUAGES = [
  { value: "id", label: "Indonesia", icon: LanguagesIcon },
  { value: "en", label: "Inggris", icon: GlobeIcon },
  { value: "auto", label: "Otomatis", icon: SparklesIcon },
];

type Status = "idle" | "preparing" | "transcribing";

export function useTranscribe() {
  const [input, setInput] = useState(useTab().file ?? "");
  const [language, setLanguage] = useState(LANGUAGES[0].value);
  const model = useModel("whisper");
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ text: string; srt: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  // Konversi audio tidak bisa dihentikan, jadi batalnya dicatat di sini.
  const cancelled = useRef(false);

  function selectInput(path: string) {
    setInput(path);
    setResult(null);
    setError("");
  }

  function progressChannel() {
    setProgress(0);
    const channel = new Channel<number>();
    channel.onmessage = setProgress;
    return channel;
  }

  async function transcribe() {
    setResult(null);
    setError("");
    cancelled.current = false;
    setStatus("preparing");
    try {
      const wav = await toWav(input);
      if (cancelled.current) return;
      const audio = await invoke<string>("save_audio", wav);
      if (cancelled.current) return;

      setStatus("transcribing");
      setResult(
        await invoke("transcribe", {
          audio,
          language,
          onProgress: progressChannel(),
        }),
      );
    } catch (e) {
      if (!cancelled.current) setError(String(e));
    } finally {
      setStatus("idle");
    }
  }

  async function cancel() {
    cancelled.current = true;
    // Saat masih menyiapkan audio, proses yang berjalan milik tab lain.
    if (status === "transcribing") await invoke("cancel_transcribe");
  }

  /** Teks bisa dikoreksi dulu sebelum disalin atau disimpan. */
  function editText(text: string) {
    setResult((current) => current && { ...current, text });
  }

  async function saveAs(extension: "txt" | "srt") {
    if (!result) return;
    setError("");
    try {
      const destination = await save({
        defaultPath: input.replace(/\.[^.\\/]+$/, "") + `.${extension}`,
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
      if (!destination) return;
      const contents = extension === "txt" ? result.text : result.srt;
      await invoke("save_text", { destination, contents });
    } catch (e) {
      setError(String(e));
    }
  }

  return {
    input,
    selectInput,
    language,
    setLanguage,
    model,
    status,
    busy: status !== "idle",
    progress,
    result,
    editText,
    saveAs,
    error,
    transcribe,
    cancel,
  };
}
