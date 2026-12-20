import { useEffect, useSyncExternalStore } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";

/** Ukuran unduhan pertama kali, dalam byte (rilis Desember 2026). */
export const DOWNLOADER_SIZE = {
  ytDlp: 23_676_803,
  ffmpeg: 81_411_196,
};

type State = {
  /** null = belum dicek. */
  checked: boolean;
  ytDlp: string | null;
  ffmpeg: boolean;
  installing: boolean;
  part: "yt-dlp" | "ffmpeg" | null;
  progress: number;
  error: string;
};

// Satu status untuk seluruh aplikasi, seperti model: pemasangan di Pengaturan
// langsung terlihat di Unduh Media, dan tidak bisa berjalan dua kali.
let state: State = {
  checked: false,
  ytDlp: null,
  ffmpeg: false,
  installing: false,
  part: null,
  progress: 0,
  error: "",
};
const listeners = new Set<() => void>();
let cancelled = false;

function set(changes: Partial<State>) {
  state = { ...state, ...changes };
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

async function check() {
  try {
    const status = await invoke<{ ytDlp: string | null; ffmpeg: boolean }>(
      "media_status",
    );
    set({ checked: true, ...status });
  } catch (e) {
    set({ checked: true, error: String(e) });
  }
}

/** `update`: unduh ulang yt-dlp versi terbaru; yang belum ada ikut dipasang. */
async function install(update: boolean) {
  if (state.installing) return;
  cancelled = false;
  set({ installing: true, progress: 0, part: null, error: "" });
  const onProgress = new Channel<{ part: "yt-dlp" | "ffmpeg"; percent: number }>();
  onProgress.onmessage = ({ part, percent }) =>
    set({ part, progress: percent });
  try {
    await invoke("media_install", { update, onProgress });
  } catch (e) {
    if (!cancelled) set({ error: String(e) });
  } finally {
    set({ installing: false, part: null });
    await check();
  }
}

async function cancel() {
  cancelled = true;
  await invoke("media_cancel_install");
}

/** Status yt-dlp dan ffmpeg, serta pemasangannya. */
export function useDownloader() {
  const current = useSyncExternalStore(subscribe, () => state);

  useEffect(() => {
    if (!state.checked) check();
  }, []);

  return {
    ...current,
    ready: current.ytDlp !== null && current.ffmpeg,
    install: () => install(false),
    update: () => install(true),
    cancel,
    refresh: check,
  };
}

export type Downloader = ReturnType<typeof useDownloader>;
