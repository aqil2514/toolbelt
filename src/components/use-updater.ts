import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { check, type Update } from "@tauri-apps/plugin-updater";

type State = {
  status: "idle" | "checking" | "latest" | "available" | "downloading";
  version: string;
  /** null = ukuran unduhan tidak diketahui. */
  progress: number | null;
  message: string;
  /** Pemberitahuan ditutup dengan "Nanti". */
  dismissed: boolean;
};

// Satu status untuk pemberitahuan dan halaman Pengaturan.
let state: State = {
  status: "idle",
  version: "",
  progress: null,
  message: "",
  dismissed: false,
};
const listeners = new Set<() => void>();
let update: Update | null = null;
let downloaded = false;
let tabsBusy = false;

function set(changes: Partial<State>) {
  state = { ...state, ...changes };
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useUpdater() {
  return useSyncExternalStore(subscribe, () => state);
}

/** Proses yang berjalan di tab hanya diketahui frontend. */
export function setTabsBusy(busy: boolean) {
  tabsBusy = busy;
}

export function dismissUpdate() {
  set({ dismissed: true });
}

/** `silent`: pengecekan saat aplikasi dibuka, gagalnya tidak ditampilkan. */
export async function checkUpdate(silent = false) {
  if (state.status === "checking" || state.status === "downloading") return;
  const previous = state.status;
  set({ status: "checking", message: "" });
  try {
    const found = await check();
    if (found?.version !== update?.version) downloaded = false;
    update = found;
    set(
      found
        ? { status: "available", version: found.version, dismissed: false }
        : { status: "latest" },
    );
  } catch (e) {
    set({
      status: previous,
      message: silent ? "" : `Gagal mengecek pembaruan: ${e}`,
    });
  }
}

const isBusy = async () => tabsBusy || (await invoke<boolean>("app_busy"));

const WAIT =
  "Masih ada proses yang berjalan. Tunggu sampai selesai, lalu tekan Perbarui lagi.";

export async function installUpdate() {
  if (!update || state.status === "downloading") return;
  set({ message: "", dismissed: false });
  try {
    if (await isBusy()) return set({ message: WAIT });

    if (!downloaded) {
      set({ status: "downloading", progress: null });
      let total = 0;
      let received = 0;
      await update.download((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress" && total) {
          received += event.data.chunkLength;
          set({ progress: Math.min((received / total) * 100, 100) });
        }
      });
      downloaded = true;
      set({ status: "available" });
      // Bisa saja ada proses yang dimulai selama mengunduh.
      if (await isBusy()) return set({ message: WAIT });
    }

    // Di Windows aplikasi ditutup di sini, lalu dibuka lagi oleh installer.
    await update.install();
  } catch (e) {
    set({ status: "available", message: `Gagal memperbarui: ${e}` });
  }
}
