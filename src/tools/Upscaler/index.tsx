import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { FileField } from "@/components/file-field";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpscale } from "./logics";
import { ModelSelect } from "./model-select";
import { invoke } from "@tauri-apps/api/core";

export default function Upscaler() {
  const {
    busy,
    error,
    pickExe,
    pickInput,
    progress,
    result,
    setModel,
    upscale,
    exe,
    input,
    model,
  } = useUpscale();

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">Upscaler</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <FileField
          label="Lokasi Real-ESRGAN"
          value={exe}
          onPick={pickExe}
          disabled={busy}
        />
        <FileField
          label="Pilih gambar"
          value={input}
          onPick={pickInput}
          disabled={busy}
        />
        <ModelSelect value={model} onChange={setModel} disabled={busy} />

        {busy && <ProgressBar value={progress} />}

        <Button onClick={upscale} disabled={busy || !exe || !input}>
          {busy ? "Memproses..." : "Upscale"}
        </Button>
        {busy && (
          <Button variant="outline" onClick={() => invoke("cancel_upscale")}>
            Batal
          </Button>
        )}

        {result && (
          <div className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm">
            <span className="min-w-0 flex-1 break-all">Selesai: {result}</span>
            <Button variant="outline" onClick={() => revealItemInDir(result)}>
              Buka folder
            </Button>
          </div>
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
