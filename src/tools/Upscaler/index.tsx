import { ImageField } from "@/components/image-field";
import { ImageSkeleton } from "@/components/image-skeleton";
import { ResultPreview } from "@/components/result-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ToolState } from "@/components/layout";
import { useOutletContext } from "react-router-dom";
import { ModelSelect } from "./model-select";
import { invoke } from "@tauri-apps/api/core";

export default function Upscaler() {
  const {
    busy,
    error,
    selectInput,
    progress,
    result,
    setModel,
    upscale,
    input,
    model,
  } = useOutletContext<ToolState>().upscaler;

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">Upscaler</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <ImageField value={input} onChange={selectInput} disabled={busy} />
        <ModelSelect value={model} onChange={setModel} disabled={busy} />

        <Button onClick={upscale} disabled={busy || !input}>
          {busy ? "Memproses..." : "Upscale"}
        </Button>
        {busy && (
          <Button variant="outline" onClick={() => invoke("cancel_upscale")}>
            Batal
          </Button>
        )}

        {busy && <ImageSkeleton progress={progress} />}

        {result && (
          <ResultPreview
            key={result}
            input={input}
            result={result}
            suffix="-4x"
            extensions={["png", "jpg", "webp"]}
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
