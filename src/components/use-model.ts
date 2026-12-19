import { useEffect, useSyncExternalStore } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";

export type ModelId =
  | "whisper"
  | "modnet"
  | "isnet"
  | "isnet-anime"
  | "realesrgan";

type State = {
  /** null = belum dicek. */
  ready: boolean | null;
  downloading: boolean;
  progress: number;
  error: string;
};

// Satu status per model untuk seluruh aplikasi: model yang diunduh di satu tool
// langsung dianggap ada di tool lain, dan tidak bisa diunduh dua kali.
const states = new Map<ModelId, State>();
const listeners = new Set<() => void>();
const cancelled = new Set<ModelId>();
const EMPTY: State = {
  ready: null,
  downloading: false,
  progress: 0,
  error: "",
};

const get = (id: ModelId) => states.get(id) ?? EMPTY;

function set(id: ModelId, changes: Partial<State>) {
  states.set(id, { ...get(id), ...changes });
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

async function download(id: ModelId) {
  if (get(id).downloading) return;
  cancelled.delete(id);
  set(id, { downloading: true, progress: 0, error: "" });

  const onProgress = new Channel<number>();
  onProgress.onmessage = (progress) => set(id, { progress });
  try {
    await invoke("download_model", { id, onProgress });
    set(id, { ready: true });
  } catch (e) {
    if (!cancelled.has(id)) set(id, { error: String(e) });
  } finally {
    set(id, { downloading: false });
  }
}

async function cancel(id: ModelId) {
  cancelled.add(id);
  await invoke("cancel_download", { id });
}

function check(id: ModelId) {
  return invoke<boolean>("model_ready", { id })
    .then((ready) => set(id, { ready }))
    .catch((e) => set(id, { error: String(e) }));
}

/** Cek ulang setelah folder model diganti atau model dihapus. */
export function refreshModels() {
  return Promise.all([...states.keys()].map(check));
}

/** Status satu model: sudah ada atau belum, serta unduhannya. */
export function useModel(id: ModelId) {
  const state = useSyncExternalStore(subscribe, () => get(id));

  useEffect(() => {
    check(id);
  }, [id]);

  return { ...state, download: () => download(id), cancel: () => cancel(id) };
}

export type Model = ReturnType<typeof useModel>;
