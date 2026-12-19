import { useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";

export type ModelId = "whisper" | "modnet" | "isnet" | "isnet-anime" | "realesrgan";

/** Status satu model: sudah ada atau belum, serta unduhannya. */
export function useModel(id: ModelId) {
  // null = belum dicek.
  const [ready, setReady] = useState<boolean | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const cancelled = useRef(false);

  useEffect(() => {
    invoke<boolean>("model_ready", { id })
      .then(setReady)
      .catch((e) => setError(String(e)));
  }, [id]);

  async function download() {
    setError("");
    setProgress(0);
    cancelled.current = false;
    const onProgress = new Channel<number>();
    onProgress.onmessage = setProgress;

    setDownloading(true);
    try {
      await invoke("download_model", { id, onProgress });
      setReady(true);
    } catch (e) {
      if (!cancelled.current) setError(String(e));
    } finally {
      setDownloading(false);
    }
  }

  async function cancel() {
    cancelled.current = true;
    await invoke("cancel_download", { id });
  }

  return { ready, downloading, progress, error, download, cancel };
}

export type Model = ReturnType<typeof useModel>;
