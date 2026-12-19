import { FileField } from "@/components/file-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { ResultPreview } from "@/components/result-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OptionSelect } from "./option-select";
import {
  BACKGROUNDS,
  MODES,
  TOLERANCES,
  useRemoveBackground,
} from "./logics";

export default function RemoveBackground() {
  const {
    input,
    pickInput,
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

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">Hapus Latar</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <FileField
          label="Pilih gambar"
          value={input}
          onPick={pickInput}
          disabled={busy}
        />
        <OptionSelect
          label="Jenis"
          options={MODES}
          value={mode}
          onChange={setMode}
          disabled={busy}
        />
        {mode === "solid" && (
          <OptionSelect
            label="Toleransi"
            options={TOLERANCES}
            value={tolerance}
            onChange={setTolerance}
            disabled={busy}
          />
        )}
        <OptionSelect
          label="Latar"
          options={BACKGROUNDS}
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
            suffix={`-${result.background}`}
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
