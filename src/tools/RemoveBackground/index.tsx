import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { ResultPreview } from "@/components/result-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ColorField } from "./color-field";
import { IconOptions } from "./icon-options";
import { MODES, TOLERANCES } from "./logics";
import type { ToolState } from "@/components/layout";
import { useOutletContext } from "react-router-dom";

export default function RemoveBackground() {
  const {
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
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">Hapus Latar</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <ImageField value={input} onChange={selectInput} disabled={busy} />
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
          value={background}
          onChange={setBackground}
          disabled={busy}
        />

        <Button onClick={process} disabled={busy || !input}>
          {busy ? "Memproses..." : "Proses"}
        </Button>

        {busy && <ImageSkeleton />}

        {result && (
          <ResultPreview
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
      </CardContent>
    </Card>
  );
}
