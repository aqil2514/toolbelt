import { useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { downloadDir, homeDir } from "@tauri-apps/api/path";
import { useDownloader } from "@/components/use-downloader";
import type { ModelId } from "@/components/use-model";
import { TRANSPARENT } from "@/components/color-field";
import { SWATCHES } from "@/tools/RemoveBackground/logics";
import { composableFor, TOOLS, type StepId, type Tool } from "@/tools/list";
import type {
  Browser,
  DownloadMode,
  Info,
  LinkItem,
  RunEvent,
  StepSettings,
} from "./types";

const FOLDER_KEY = "unduh-media-folder";

export const DEFAULT_SETTINGS: StepSettings = {
  upscaler: { model: "realesrgan-x4plus", skala: 4 },
  "hapus-latar": { warna: [219, 21, 20], mode: "portrait", toleransi: 25 },
  transkrip: { bahasa: "id", format: "srt" },
};

/** Jenis masukan untuk langkah: gambar, atau rekaman (video dan suara). */
export function acceptsOf(item: LinkItem): Tool["accepts"] | null {
  if (!item.info) return null;
  if (item.info.kind === "image") return "image";
  return "audio";
}

export const toolOf = (step: StepId) =>
  TOOLS.find((t) => t.composable === step)!;

/** Model yang dibutuhkan langkah ini dengan pengaturannya sekarang. */
export function modelOf(step: StepId, settings: StepSettings): ModelId | null {
  if (step === "upscaler") return "realesrgan";
  if (step === "transkrip") return "whisper";
  const mode = settings["hapus-latar"].mode;
  return (
    ({ portrait: "modnet", general: "isnet", anime: "isnet-anime" } as const)[
      mode as "portrait"
    ] ?? null
  );
}

export function toRgb(hex: string): [number, number, number] | null {
  if (hex === TRANSPARENT) return null;
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

function defaultMode(info: Info): DownloadMode {
  if (info.fromThumbnail) return "thumbnail";
  if (info.kind === "image") return "original";
  return info.kind === "audio" ? "audio" : "video";
}

/** Pilihan terakhir per jenis berkas, dipakai untuk link baru. */
type Preset = Pick<LinkItem, "steps" | "settings" | "background">;

function newItem(url: string): LinkItem {
  return {
    id: crypto.randomUUID(),
    url,
    info: null,
    checking: false,
    infoError: "",
    download: { mode: "original", quality: null, browser: null },
    steps: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    background: SWATCHES[0].value,
    status: "idle",
    current: null,
    progress: 0,
    results: [],
    error: "",
    errorStep: null,
  };
}

/** Link dari teks tempelan: dipisah spasi atau baris baru. */
export function parseLinks(text: string) {
  return text
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\/\S+$/i.test(s));
}

export function useUnduhMedia() {
  const tools = useDownloader();
  const [items, setItems] = useState<LinkItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [folder, setFolderState] = useState(
    () => localStorage.getItem(FOLDER_KEY) ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presets = useRef<Partial<Record<"image" | "audio", Preset>>>({});

  useEffect(() => {
    // Bawaan: folder Unduhan, atau folder pengguna bila tidak ada.
    if (!folder)
      downloadDir()
        .catch(() => homeDir())
        .then(setFolderState)
        .catch(() => {});
  }, [folder]);

  function setFolder(path: string) {
    localStorage.setItem(FOLDER_KEY, path);
    setFolderState(path);
  }

  const update = (id: string, change: (item: LinkItem) => LinkItem) =>
    setItems((list) => list.map((i) => (i.id === id ? change(i) : i)));

  /** Pengaturan diubah: diingat untuk link baru dengan jenis yang sama. */
  function configure(id: string, change: (item: LinkItem) => LinkItem) {
    update(id, (item) => {
      const changed = change(item);
      // Pengaturan berubah setelah selesai atau gagal: link bisa dijalankan lagi.
      const next: LinkItem =
        changed.status === "done" || changed.status === "failed"
          ? { ...changed, status: "idle", error: "", errorStep: null }
          : changed;
      const accepts = acceptsOf(next);
      if (accepts === "image" || accepts === "audio") {
        presets.current[accepts] = {
          steps: next.steps,
          settings: next.settings,
          background: next.background,
        };
      }
      return next;
    });
  }

  async function check(item: LinkItem) {
    update(item.id, (i) => ({ ...i, checking: true, infoError: "" }));
    try {
      const info = await invoke<Info>("media_info", {
        url: item.url,
        browser: item.download.browser,
      });
      update(item.id, (i) => {
        const next = {
          ...i,
          info,
          checking: false,
          download: { ...i.download, mode: defaultMode(info) },
        };
        const preset = presets.current[acceptsOf(next) as "image"];
        // Langkah yang tidak cocok dengan jenis berkasnya dibuang.
        const allowed = composableFor(acceptsOf(next)!).map((t) => t.composable);
        return preset
          ? { ...next, ...structuredClone(preset), steps: preset.steps.filter((s) => allowed.includes(s)) }
          : { ...next, steps: next.steps.filter((s) => allowed.includes(s)) };
      });
    } catch (e) {
      update(item.id, (i) => ({ ...i, checking: false, infoError: String(e) }));
    }
  }

  // Link yang ditambahkan sebelum yt-dlp terpasang diperiksa setelahnya.
  useEffect(() => {
    if (!tools.ready) return;
    items
      .filter((i) => !i.info && !i.checking && !i.infoError)
      .forEach(check);
  }, [tools.ready, items]);

  function add(text: string) {
    const links = parseLinks(text).filter(
      (url) => !items.some((i) => i.url === url),
    );
    if (links.length === 0) return false;
    const created = links.map(newItem);
    setItems((list) => [...list, ...created]);
    if (!selectedId) {
      setSelectedId(created[0].id);
      setTab(0);
    }
    return true;
  }

  function remove(id: string) {
    setItems((list) => list.filter((i) => i.id !== id));
    if (selectedId === id) {
      setSelectedId(items.find((i) => i.id !== id)?.id ?? null);
      setTab(0);
    }
  }

  function select(id: string) {
    setSelectedId(id);
    setTab(0);
  }

  function toggleStep(id: string, step: StepId) {
    configure(id, (item) => {
      const on = item.steps.includes(step);
      // Urutan langkah mengikuti urutan daftar alat.
      const steps = TOOLS.map((t) => t.composable).filter(
        (s): s is StepId =>
          s !== null && (s === step ? !on : item.steps.includes(s)),
      );
      // Hasil lama tidak cocok lagi dengan langkah yang baru.
      return { ...item, steps, results: item.results.slice(0, 1) };
    });
    setTab((t) => Math.min(t, items.find((i) => i.id === id)!.steps.length));
  }

  function setBrowser(id: string, browser: Browser | null) {
    update(id, (i) => ({ ...i, download: { ...i.download, browser } }));
  }

  async function missingModels(list: LinkItem[]) {
    const needed = new Set<ModelId>();
    for (const item of list)
      for (const step of item.steps) {
        const model = modelOf(step, item.settings);
        if (model) needed.add(model);
      }
    const missing: ModelId[] = [];
    for (const id of needed)
      if (!(await invoke<boolean>("model_ready", { id }))) missing.push(id);
    return missing;
  }

  async function start() {
    setError("");
    const runnable = items.filter((i) => i.info && i.status !== "done");
    if (runnable.length === 0) {
      setError("Tidak ada link yang siap. Tunggu sampai link selesai diperiksa.");
      return;
    }
    const missing = await missingModels(runnable);
    if (missing.length > 0) {
      const names: Record<ModelId, string> = {
        realesrgan: "upscale",
        modnet: "foto orang",
        isnet: "objek umum",
        "isnet-anime": "anime",
        whisper: "transkrip",
      };
      setError(
        `Model ${missing.map((m) => names[m]).join(", ")} belum diunduh. Buka tab langkahnya untuk mengunduhnya dulu.`,
      );
      return;
    }

    const ids = new Set(runnable.map((i) => i.id));
    setItems((list) =>
      list.map((i) =>
        ids.has(i.id)
          ? { ...i, status: "queued", current: null, progress: 0, results: [], error: "", errorStep: null }
          : i,
      ),
    );

    const onEvent = new Channel<RunEvent>();
    onEvent.onmessage = (event) =>
      update(event.link, (item) => {
        switch (event.kind) {
          case "started":
            return { ...item, status: "running", current: event.step, progress: 0 };
          case "progress":
            return { ...item, progress: event.percent };
          case "done": {
            const results = [...item.results];
            results[event.step] = { files: event.files, text: event.text, note: event.note };
            const last = event.step === item.steps.length;
            return {
              ...item,
              results,
              status: last ? "done" : item.status,
              current: last ? null : item.current,
            };
          }
          case "failed":
            return {
              ...item,
              status: "failed",
              current: null,
              error: event.message,
              errorStep: event.step,
            };
        }
      });

    setBusy(true);
    try {
      await invoke("media_run", {
        job: {
          outputFolder: folder,
          links: runnable.map((item) => ({
            id: item.id,
            url: item.url,
            download: item.download,
            steps: item.steps.map((step) => ({
              tool: step,
              settings:
                step === "hapus-latar"
                  ? { ...item.settings[step], warna: toRgb(item.background) }
                  : item.settings[step],
            })),
          })),
        },
        onEvent,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      // Link yang belum sempat jalan (dihentikan) kembali siap.
      setItems((list) =>
        list.map((i) =>
          i.status === "queued" || i.status === "running"
            ? { ...i, status: "idle", current: null }
            : i,
        ),
      );
    }
  }

  const stop = () => invoke("media_cancel").catch((e) => setError(String(e)));

  const selected = items.find((i) => i.id === selectedId) ?? null;

  return {
    tools,
    items,
    selected,
    select,
    tab: selected ? Math.min(tab, selected.steps.length) : 0,
    setTab,
    folder,
    setFolder,
    busy,
    error,
    add,
    remove,
    check,
    configure,
    toggleStep,
    setBrowser,
    start,
    stop,
  };
}

export type UnduhMedia = ReturnType<typeof useUnduhMedia>;
