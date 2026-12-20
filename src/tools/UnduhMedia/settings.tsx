import {
  CaptionsIcon,
  FileTextIcon,
  FilesIcon,
  MusicIcon,
  VideoIcon,
} from "lucide-react";
import { ColorField } from "@/components/color-field";
import { IconOptions } from "@/components/icon-options";
import { ModelDownload } from "@/components/model-download";
import { useModel, type ModelId } from "@/components/use-model";
import {
  MODES,
  SWATCHES,
  TOLERANCES,
} from "@/tools/RemoveBackground/logics";
import { LANGUAGES } from "@/tools/Transcribe/logics";
import { MODELS, SCALABLE_MODEL, SCALES } from "@/tools/Upscaler/logics";
import type { StepId } from "@/tools/list";
import { modelOf } from "./logics";
import type { Browser, LinkItem, StepSettings } from "./types";

const MODEL_NAMES: Record<ModelId, string> = {
  realesrgan: "Model upscale (±45 MB)",
  modnet: "Model foto orang (±26 MB)",
  isnet: "Model objek umum (±180 MB)",
  "isnet-anime": "Model anime (±180 MB)",
  whisper: "Model transkrip (±490 MB)",
};

const FORMATS = [
  { value: "txt", label: "Teks .txt", icon: FileTextIcon },
  { value: "srt", label: "Subtitle .srt", icon: CaptionsIcon },
  { value: "both", label: "Keduanya", icon: FilesIcon },
];

const SAVE_AS = [
  { value: "video", label: "Video", icon: VideoIcon },
  { value: "audio", label: "Suara saja", icon: MusicIcon },
];

const BROWSERS: { value: Browser | ""; label: string }[] = [
  { value: "", label: "Tidak perlu" },
  { value: "firefox", label: "Firefox" },
  { value: "chrome", label: "Chrome" },
  { value: "edge", label: "Edge" },
  { value: "brave", label: "Brave" },
];

/** Hanya kualitas yang bisa dipilih di Rust (`ytdlp::QUALITIES`). */
const QUALITIES = [2160, 1440, 1080, 720, 480, 360];

const SELECT =
  "h-10 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-50";

type Change = (change: (item: LinkItem) => LinkItem) => void;

function ModelNotice({ id }: { id: ModelId }) {
  const model = useModel(id);
  return <ModelDownload model={model} name={MODEL_NAMES[id]} />;
}

/** Pengaturan tab Unduhan: simpan sebagai, kualitas, cookie browser. */
export function DownloadSettings({
  item,
  disabled,
  onChange,
  onBrowser,
  onRecheck,
}: {
  item: LinkItem;
  disabled: boolean;
  onChange: Change;
  onBrowser: (browser: Browser | null) => void;
  onRecheck: () => void;
}) {
  const { info, download } = item;
  const qualities = QUALITIES.filter((q) =>
    info?.heights.some((h) => h >= q),
  );

  return (
    <>
      {info?.kind === "video" && (
        <IconOptions
          label="Simpan sebagai"
          options={SAVE_AS}
          value={download.mode === "audio" ? "audio" : "video"}
          onChange={(mode) =>
            onChange((i) => ({
              ...i,
              download: { ...i.download, mode: mode as "video" | "audio" },
              // Suara saja: langkah gambar tidak berlaku, tetapi Transkrip tetap.
            }))
          }
          disabled={disabled}
        />
      )}
      {info?.kind === "video" && download.mode === "video" && (
        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            Kualitas maksimal
          </span>
          <select
            className={SELECT}
            value={download.quality ?? ""}
            disabled={disabled}
            onChange={(e) =>
              onChange((i) => ({
                ...i,
                download: {
                  ...i.download,
                  quality: e.target.value ? Number(e.target.value) : null,
                },
              }))
            }
          >
            <option value="">Terbaik</option>
            {qualities.map((q) => (
              <option key={q} value={q}>
                {q}p
              </option>
            ))}
          </select>
        </label>
      )}
      {info?.kind === "image" && (
        <p className="text-sm text-muted-foreground">
          {info.fromThumbnail
            ? "Gambar diambil dari ukuran terbesar yang disediakan situsnya."
            : "Gambar diunduh apa adanya."}
        </p>
      )}

      <label className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-muted-foreground">
          Login dari browser
        </span>
        <select
          className={SELECT}
          value={download.browser ?? ""}
          disabled={disabled}
          onChange={(e) => onBrowser((e.target.value || null) as Browser | null)}
        >
          {BROWSERS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">
          Hanya untuk konten yang butuh login. Cookie dibaca yt-dlp langsung dari
          browser itu dan tidak disimpan Toolbelt. Chrome dan Edge sering
          menolak selama browsernya terbuka; Firefox paling andal.
        </span>
      </label>
      {download.browser && (
        <button
          type="button"
          className="self-start text-sm font-medium text-primary hover:underline disabled:opacity-50"
          onClick={onRecheck}
          disabled={disabled || item.checking}
        >
          Periksa ulang link dengan login ini
        </button>
      )}
    </>
  );
}

/** Pengaturan satu langkah; sama dengan pilihan di alat aslinya. */
export function StepSettingsPanel({
  step,
  item,
  disabled,
  onChange,
}: {
  step: StepId;
  item: LinkItem;
  disabled: boolean;
  onChange: Change;
}) {
  const set = <K extends StepId>(key: K, value: Partial<StepSettings[K]>) =>
    onChange((i) => ({
      ...i,
      settings: { ...i.settings, [key]: { ...i.settings[key], ...value } },
      // Pengaturan berubah: hasil langkah ini dan sesudahnya tidak berlaku.
      results: i.results.slice(0, i.steps.indexOf(key) + 1),
    }));
  const model = modelOf(step, item.settings);

  return (
    <>
      {step === "upscaler" && (
        <>
          <IconOptions
            label="Model"
            options={MODELS}
            value={item.settings.upscaler.model}
            onChange={(model) =>
              set("upscaler", {
                model,
                skala: model === SCALABLE_MODEL ? item.settings.upscaler.skala : 4,
              })
            }
            disabled={disabled}
          />
          <IconOptions
            label="Skala"
            options={SCALES}
            value={String(item.settings.upscaler.skala)}
            onChange={(skala) => set("upscaler", { skala: Number(skala) })}
            disabled={disabled || item.settings.upscaler.model !== SCALABLE_MODEL}
          />
          <p className="text-xs text-muted-foreground">
            Model Foto dan Ilustrasi hanya bisa 4x.
          </p>
        </>
      )}

      {step === "hapus-latar" && (
        <>
          <IconOptions
            label="Mode"
            options={MODES}
            value={item.settings["hapus-latar"].mode}
            onChange={(mode) => set("hapus-latar", { mode })}
            disabled={disabled}
          />
          {item.settings["hapus-latar"].mode === "solid" && (
            <IconOptions
              label="Toleransi warna"
              options={TOLERANCES}
              value={String(item.settings["hapus-latar"].toleransi)}
              onChange={(t) => set("hapus-latar", { toleransi: Number(t) })}
              disabled={disabled}
            />
          )}
          <ColorField
            swatches={SWATCHES}
            value={item.background}
            onChange={(background) =>
              onChange((i) => ({
                ...i,
                background,
                results: i.results.slice(0, i.steps.indexOf("hapus-latar") + 1),
              }))
            }
            disabled={disabled}
          />
        </>
      )}

      {step === "transkrip" && (
        <>
          <IconOptions
            label="Bahasa"
            options={LANGUAGES}
            value={item.settings.transkrip.bahasa}
            onChange={(bahasa) => set("transkrip", { bahasa })}
            disabled={disabled}
          />
          <IconOptions
            label="Simpan sebagai"
            options={FORMATS}
            value={item.settings.transkrip.format}
            onChange={(format) =>
              set("transkrip", { format: format as "txt" | "srt" | "both" })
            }
            disabled={disabled}
          />
        </>
      )}

      {model && <ModelNotice key={model} id={model} />}
    </>
  );
}
