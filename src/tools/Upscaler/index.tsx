import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { useOutletContext } from "react-router-dom";
import { CompareSlider } from "@/components/compare-slider";
import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import type { ToolState } from "@/components/layout";
import { ModelDownload } from "@/components/model-download";
import { SaveResult } from "@/components/save-result";
import { ToolPage } from "@/components/tool-page";
import { Button } from "@/components/ui/button";
import { IconOptions } from "@/components/icon-options";
import { MODELS, SCALABLE_MODEL, SCALES } from "./logics";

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
  } = useOutletContext<ToolState>().upscaler;

  return (
    <ToolPage
      title="Upscaler"
      main={
        <ImageField value={input} onChange={selectInput} disabled={busy}>
          {busy ? (
            <ImageSkeleton progress={progress} />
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
      }
    >
      <IconOptions
        label="Model"
        options={MODELS}
        value={model}
        onChange={setModel}
        disabled={busy}
      />
      {model === SCALABLE_MODEL && (
        <IconOptions
          label="Skala"
          options={SCALES}
          value={scale}
          onChange={setScale}
          disabled={busy}
        />
      )}

      <ModelDownload model={weights} name="Model upscale (±45 MB)" />
      <Button onClick={upscale} disabled={busy || !input || !weights.ready}>
        {busy ? "Memproses..." : "Upscale"}
      </Button>
      {busy && (
        <Button variant="outline" onClick={() => invoke("cancel_upscale")}>
          Batal
        </Button>
      )}

      {result && (
        <SaveResult
          key={result.path}
          input={input}
          result={result.path}
          suffix={`-${result.scale}x`}
          extensions={["png", "jpg", "webp"]}
        />
      )}

      {error && (
        <pre className="rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
          {error}
        </pre>
      )}
    </ToolPage>
  );
}
