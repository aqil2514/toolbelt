import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { SaveResult } from "@/components/save-result";
import { ToolPage } from "@/components/tool-page";
import { CompareSlider } from "@/components/compare-slider";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { ColorField } from "@/components/color-field";
import { IconOptions } from "@/components/icon-options";
import { useState } from "react";
import {
  ModeSwitch,
  QueueControls,
  QueueList,
  useQueue,
} from "@/components/queue";
import { TRANSPARENT } from "@/components/color-field";
import {
  MODES,
  SWATCHES,
  TOLERANCES,
  suffixOf,
  toRgb,
  useRemoveBackground,
} from "./logics";
import { SparklesIcon } from "lucide-react";
import { useTabTask } from "@/tabs/context";
import { ModelDownload } from "@/components/model-download";

const MODEL_NAMES: Record<string, string> = {
  portrait: "Model foto orang (±26 MB)",
  general: "Model objek umum (±180 MB)",
  anime: "Model anime (±180 MB)",
};

export default function RemoveBackground() {
  const {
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
  } = useRemoveBackground();
  useTabTask(busy);
  const [view, setView] = useState<"satu" | "banyak">("satu");
  const queue = useQueue("hapus-latar");
  // Pengaturan antrean terkunci selama antrean berjalan.
  const locked = busy || (view === "banyak" && queue.running);

  return (
    <ToolPage
      title="Hapus Latar"
      description="Buang latar foto atau ganti dengan warna lain."
      note="Gambar tidak diunggah ke internet."
      main={
        <>
          <ModeSwitch value={view} onChange={setView} />
          {view === "banyak" ? (
            <QueueList queue={queue} />
          ) : (
            <ImageField
              value={input}
              onChange={selectInput}
              disabled={busy}
              output={result ? convertFileSrc(result.path) : undefined}
              seconds={result?.seconds}
            >
              {busy ? (
                <ImageSkeleton />
              ) : (
                result && (
                  <CompareSlider
                    key={result.path}
                    before={convertFileSrc(input)}
                    after={convertFileSrc(result.path)}
                  />
                )
              )}
            </ImageField>
          )}
        </>
      }
    >
      <IconOptions
        label="Jenis"
        options={MODES}
        value={mode}
        onChange={setMode}
        disabled={locked}
      />
      {mode === "solid" && (
        <IconOptions
          label="Toleransi"
          options={TOLERANCES}
          value={tolerance}
          onChange={setTolerance}
          disabled={locked}
        />
      )}
      <ColorField
        swatches={SWATCHES}
        value={background}
        onChange={setBackground}
        disabled={locked}
      />

      {weights && (
        <ModelDownload key={mode} model={weights} name={MODEL_NAMES[mode]} />
      )}
      {view === "banyak" ? (
        <QueueControls
          queue={queue}
          settings={{
            warna: background === TRANSPARENT ? null : toRgb(background),
            mode,
            toleransi: Number(tolerance),
          }}
          defaultSuffix={`_${suffixOf(background)}`}
          extension="png"
          ready={weights === null || weights.ready === true}
        />
      ) : (
        <>
          {result && (
            <SaveResult
              key={result.path}
              input={input}
              result={result.path}
              suffix={`-${result.suffix}`}
              // JPEG tidak mendukung latar transparan.
              extensions={
                result.color ? ["png", "jpg", "webp"] : ["png", "webp"]
              }
            />
          )}

          <Button
            variant={result ? "outline" : "default"}
            onClick={process}
            disabled={busy || !input || (weights !== null && !weights.ready)}
          >
            <SparklesIcon />
            {busy ? "Memproses..." : result ? "Proses ulang" : "Proses"}
          </Button>

          {error && (
            <pre className="rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
              {error}
            </pre>
          )}
        </>
      )}
    </ToolPage>
  );
}
