import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { CompareSlider } from "@/components/compare-slider";
import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { SparklesIcon } from "lucide-react";
import { useTabTask } from "@/tabs/context";
import { ModelDownload } from "@/components/model-download";
import { SaveResult } from "@/components/save-result";
import { ToolPage } from "@/components/tool-page";
import { Button } from "@/components/ui/button";
import { IconOptions } from "@/components/icon-options";
import { MODELS, SCALABLE_MODEL, SCALES, useUpscale } from "./logics";

export default function Upscaler() {
  const {
    busy,
    error,
    selectInput,
    progress,
    result,
    weights,
    setModel,
    scale,
    setScale,
    upscale,
    input,
    model,
  } = useUpscale();
  useTabTask(busy, () => invoke("cancel_upscale"));

  return (
    <ToolPage
      title="Upscaler"
      description="Perbesar gambar tanpa pecah."
      note="Gambar tidak diunggah ke internet."
      main={
        <ImageField
          value={input}
          onChange={selectInput}
          disabled={busy}
          output={result ? convertFileSrc(result.path) : undefined}
          seconds={result?.seconds}
        >
          {busy ? (
            <ImageSkeleton progress={progress} />
          ) : (
            result && (
              <CompareSlider
                key={result.path}
                before={convertFileSrc(input)}
                after={convertFileSrc(result.path)}
                afterLabel={`Hasil ${result.scale}x`}
              />
            )
          )}
        </ImageField>
      }
    >
      <IconOptions
        label="Model"
        options={MODELS}
        value={model}
        onChange={setModel}
        disabled={busy}
      />
      <IconOptions
        label="Skala"
        options={SCALES}
        // Model selain Anime cepat hanya bisa 4x.
        value={model === SCALABLE_MODEL ? scale : "4"}
        onChange={setScale}
        disabled={busy || model !== SCALABLE_MODEL}
      />

      <ModelDownload model={weights} name="Model upscale (±45 MB)" />
      {result && (
        <SaveResult
          key={result.path}
          input={input}
          result={result.path}
          suffix={`-${result.scale}x`}
          extensions={["png", "jpg", "webp"]}
        />
      )}
      <Button
        variant={result ? "outline" : "default"}
        onClick={upscale}
        disabled={busy || !input || !weights.ready}
      >
        <SparklesIcon />
        {busy ? "Memproses..." : result ? "Proses ulang" : "Upscale"}
      </Button>
      {busy && (
        <Button variant="outline" onClick={() => invoke("cancel_upscale")}>
          Batal
        </Button>
      )}

      {error && (
        <pre className="rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
          {error}
        </pre>
      )}
    </ToolPage>
  );
}
