import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import type { Model } from "@/components/use-model";

type Props = {
  model: Model;
  /** Mis. "Model upscale (±45 MB)". */
  name: string;
};

/** Ajakan mengunduh model; hilang setelah modelnya ada. */
export function ModelDownload({ model, name }: Props) {
  if (model.ready !== false) return null;

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-sm text-muted-foreground">
        {name} perlu diunduh sekali. Setelah itu berjalan tanpa internet.
      </p>
      {model.downloading ? (
        <>
          <ProgressBar value={model.progress} />
          <Button variant="outline" onClick={model.cancel}>
            Batal mengunduh
          </Button>
        </>
      ) : (
        <Button onClick={model.download}>Unduh model</Button>
      )}
      {model.error && <p className="text-sm text-destructive">{model.error}</p>}
    </div>
  );
}
