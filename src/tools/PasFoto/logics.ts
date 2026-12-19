import { useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { ImageIcon } from "lucide-react";
import type { Swatch } from "@/components/color-field";
import { useModel } from "@/components/use-model";
import { useTab } from "@/tabs/context";
import {
  cropImage,
  cropRect,
  renderSheets,
  type Crop,
  type Size,
} from "./image";
import { arrange, SIZES, type Counts, type PaperId } from "./layout";

export const ORIGINAL = "original";

export const BACKGROUNDS: Swatch[] = [
  { value: ORIGINAL, label: "Asli", icon: ImageIcon },
  { value: "#db1514", label: "Merah" },
  { value: "#0090ff", label: "Biru" },
  { value: "#ffffff", label: "Putih" },
];

const INITIAL_CROP: Crop = { zoom: 1, x: 0.5, y: 0.5 };

type SheetFile = { path: string; count: number };

const toRgb = (hex: string) =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

export function usePasFoto() {
  const [input, setInput] = useState(useTab().file ?? "");
  const [imageSize, setImageSize] = useState<Size | null>(null);
  const [crop, setCrop] = useState(INITIAL_CROP);
  const [background, setBackground] = useState(ORIGINAL);
  const [enhance, setEnhance] = useState(false);
  const [counts, setCounts] = useState<Counts>({
    "2x3": 4,
    "3x4": 4,
    "4x6": 2,
  });
  const [paper, setPaper] = useState<PaperId>("4R");
  const [sheets, setSheets] = useState<SheetFile[]>([]);
  const [view, setView] = useState("crop");
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const cancelled = useRef(false);
  const upscaling = useRef(false);

  const upscaleModel = useModel("realesrgan");
  const portraitModel = useModel("modnet");

  // Buram jika potongan lebih kecil dari ukuran cetak terbesar yang dipakai.
  const neededHeight = Math.max(
    0,
    ...SIZES.filter((s) => counts[s.id] > 0).map((s) => s.height),
  );
  const tooSmall =
    imageSize !== null && cropRect(imageSize, crop).height < neededHeight - 1;
  const willEnhance = enhance && tooSmall;
  const total = SIZES.reduce((sum, s) => sum + counts[s.id], 0);
  const modelsReady =
    (!willEnhance || upscaleModel.ready === true) &&
    (background === ORIGINAL || portraitModel.ready === true);

  /** Setiap perubahan pengaturan membuat lembar lama tidak berlaku. */
  function reset() {
    setSheets([]);
    setView("crop");
    setSaved("");
    setError("");
  }

  function changing<T>(setter: (value: T) => void) {
    return (value: T) => {
      reset();
      setter(value);
    };
  }

  function selectInput(path: string) {
    reset();
    setInput(path);
    setImageSize(null);
    setCrop(INITIAL_CROP);
  }

  function setCount(id: keyof Counts, value: number) {
    reset();
    setCounts((current) => ({
      ...current,
      [id]: Math.min(Math.max(value, 0), 50),
    }));
  }

  async function build() {
    reset();
    cancelled.current = false;
    const stopped = () => cancelled.current;

    try {
      setStatus("Memotong foto...");
      let photo = await invoke<string>(
        "save_pasted",
        await cropImage(input, crop),
      );
      // Potongannya dibaca lagi oleh tampilan saat lembar disusun.
      await invoke("allow_preview", { path: photo });
      if (stopped()) return;

      if (willEnhance) {
        setStatus("Memperbesar dengan AI...");
        setProgress(0);
        const onProgress = new Channel<number>();
        onProgress.onmessage = setProgress;
        upscaling.current = true;
        try {
          photo = await invoke<string>("upscale", {
            input: photo,
            model: "realesrgan-x4plus",
            scale: 4,
            onProgress,
          });
        } finally {
          upscaling.current = false;
          setProgress(undefined);
        }
        if (stopped()) return;
      }

      if (background !== ORIGINAL) {
        setStatus("Mengganti latar...");
        photo = await invoke<string>("remove_background", {
          input: photo,
          color: toRgb(background),
          mode: "portrait",
          tolerance: 0,
        });
        if (stopped()) return;
      }

      setStatus("Menyusun lembar...");
      const layout = arrange(paper, counts);
      const images = await renderSheets(photo, layout);
      const files: SheetFile[] = [];
      for (const [i, bytes] of images.entries()) {
        const path = await invoke<string>("stage_result", bytes);
        await invoke("allow_preview", { path });
        files.push({ path, count: layout[i].items.length });
      }
      if (stopped()) return;

      setSheets(files);
      setPage(0);
      setView("sheet");
    } catch (e) {
      if (!stopped()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStatus("");
    }
  }

  async function cancel() {
    cancelled.current = true;
    if (upscaling.current) await invoke("cancel_upscale");
  }

  /** Menyimpan lembar yang sedang ditampilkan. */
  async function saveSheet() {
    setError("");
    setSaved("");
    const pasted = /[\\/]pasted[\\/]tempel-\d+\.\w+$/.test(input);
    const source = pasted ? "pas-foto" : input.replace(/\.[^.\\/]+$/, "");
    const number = sheets.length > 1 ? `-${page + 1}` : "";
    try {
      const destination = await save({
        defaultPath: `${source}-pasfoto-${paper}${number}.jpg`,
        filters: [{ name: "JPEG", extensions: ["jpg"] }],
      });
      if (!destination) return;
      if (destination === input) {
        setError("File hasil tidak boleh sama dengan file asal.");
        return;
      }
      await invoke("save_result", { source: sheets[page].path, destination });
      setSaved(destination);
    } catch (e) {
      setError(String(e));
    }
  }

  return {
    input,
    selectInput,
    imageSize,
    setImageSize,
    crop,
    setCrop: changing(setCrop),
    background,
    setBackground: changing(setBackground),
    enhance,
    setEnhance: changing(setEnhance),
    counts,
    setCount,
    paper,
    setPaper: changing(setPaper),
    total,
    tooSmall,
    willEnhance,
    modelsReady,
    upscaleModel,
    portraitModel,
    sheets,
    view,
    setView,
    page,
    setPage,
    status,
    busy: status !== "",
    progress,
    error,
    saved,
    build,
    cancel,
    saveSheet,
  };
}
