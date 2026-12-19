import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { SaveResult } from "@/components/save-result";
import { ToolPage } from "@/components/tool-page";
import { CompareSlider } from "@/components/compare-slider";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { ColorField } from "@/components/color-field";
import { IconOptions } from "@/components/icon-options";
import { MODES, SWATCHES, TOLERANCES } from "./logics";
import type { ToolState } from "@/components/layout";
import { ModelDownload } from "@/components/model-download";
import { useOutletContext } from "react-router-dom";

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
  } = useOutletContext<ToolState>().removeBackground;

  return (
    <ToolPage
      title="Hapus Latar"
      main={
        <ImageField value={input} onChange={selectInput} disabled={busy}>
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
      }
    >
      <IconOptions
        label="Jenis"
        options={MODES}
        value={mode}
        onChange={setMode}
        disabled={busy}
      />
      {mode === "solid" && (
        <IconOptions
          label="Toleransi"
          options={TOLERANCES}
          value={tolerance}
          onChange={setTolerance}
          disabled={busy}
        />
      )}
      <ColorField
        swatches={SWATCHES}
        value={background}
        onChange={setBackground}
        disabled={busy}
      />

      {weights && (
        <ModelDownload
          key={mode}
          model={weights}
          name={MODEL_NAMES[mode]}
        />
      )}
      <Button
        onClick={process}
        disabled={busy || !input || (weights !== null && !weights.ready)}
      >
        {busy ? "Memproses..." : "Proses"}
      </Button>

      {result && (
        <SaveResult
          key={result.path}
          input={input}
          result={result.path}
          suffix={`-${result.suffix}`}
          // JPEG tidak mendukung latar transparan.
          extensions={result.color ? ["png", "jpg", "webp"] : ["png", "webp"]}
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
