import { convertFileSrc } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ColorField } from "@/components/color-field";
import { ImageField } from "@/components/image-field";
import { useTabTask } from "@/tabs/context";
import { ModelDownload } from "@/components/model-download";
import { ProgressBar } from "@/components/progress-bar";
import { ToolPage } from "@/components/tool-page";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Cropper } from "./cropper";
import { PAPERS, SIZES, type PaperId } from "./layout";
import { BACKGROUNDS, ORIGINAL, usePasFoto } from "./logics";

export default function PasFoto() {
  const state = usePasFoto();
  const { input, busy, sheets, view, page, error, saved } = state;
  const sheet = sheets[page];
  useTabTask(busy, state.cancel);

  return (
    <ToolPage
      title="Pas Foto"
      description="Susun 2×3, 3×4, dan 4×6 cm di kertas siap cetak."
      note="Foto tidak diunggah ke internet."
      main={
        <>
          {input && (
            <ToggleGroup
              type="single"
              variant="outline"
              value={view}
              onValueChange={(next) => next && state.setView(next)}
              aria-label="Tampilan"
            >
              <ToggleGroupItem value="crop">Potong</ToggleGroupItem>
              <ToggleGroupItem value="sheet" disabled={!sheet}>
                Lembar
              </ToggleGroupItem>
            </ToggleGroup>
          )}

          <ImageField
            value={input}
            onChange={state.selectInput}
            disabled={busy}
          >
            {input &&
              (view === "sheet" && sheet ? (
                <div className="flex w-full flex-col items-center gap-3">
                  <img
                    src={convertFileSrc(sheet.path)}
                    alt={`Lembar ${page + 1}`}
                    className="max-h-[55vh] max-w-full border shadow"
                  />
                  {sheets.length > 1 && (
                    <div className="flex items-center gap-3 text-sm">
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Lembar sebelumnya"
                        disabled={page === 0}
                        onClick={() => state.setPage(page - 1)}
                      >
                        <ChevronLeftIcon />
                      </Button>
                      Lembar {page + 1} dari {sheets.length}
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Lembar berikutnya"
                        disabled={page === sheets.length - 1}
                        onClick={() => state.setPage(page + 1)}
                      >
                        <ChevronRightIcon />
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <Cropper
                  key={input}
                  path={input}
                  size={state.imageSize}
                  onSize={state.setImageSize}
                  crop={state.crop}
                  // Saat diproses, potongan tidak boleh berubah.
                  onChange={busy ? () => {} : state.setCrop}
                />
              ))}
          </ImageField>
        </>
      }
    >
      <ColorField
        swatches={BACKGROUNDS}
        value={state.background}
        onChange={state.setBackground}
        disabled={busy}
      />
      {state.background !== ORIGINAL && (
        <ModelDownload
          model={state.portraitModel}
          name="Model foto orang (±26 MB)"
        />
      )}

      <div className="flex flex-col gap-2">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Perbesar dengan AI
          <Switch
            checked={state.enhance}
            onCheckedChange={state.setEnhance}
            disabled={busy}
          />
        </label>
        {state.tooSmall && !state.enhance && (
          <p className="text-sm text-destructive">
            Potongan ini terlalu kecil dan akan buram saat dicetak. Perkecil
            zoom, atau nyalakan perbesaran AI.
          </p>
        )}
        {state.enhance && input && !state.tooSmall && (
          <p className="text-sm text-muted-foreground">
            Tidak diperlukan: potongan sudah cukup besar.
          </p>
        )}
        {state.willEnhance && (
          <ModelDownload
            model={state.upscaleModel}
            name="Model upscale (±45 MB)"
          />
        )}
      </div>

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">Jumlah</legend>
        {SIZES.map(({ id, label }) => (
          <div key={id} className="flex items-center gap-2">
            <span className="flex-1 text-sm">{label} cm</span>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Kurangi ${label}`}
              onClick={() => state.setCount(id, state.counts[id] - 1)}
            >
              −
            </Button>
            <span className="w-8 text-center text-sm tabular-nums">
              {state.counts[id]}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Tambah ${label}`}
              onClick={() => state.setCount(id, state.counts[id] + 1)}
            >
              +
            </Button>
          </div>
        ))}
      </fieldset>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Kertas</span>
        <ToggleGroup
          type="single"
          variant="outline"
          value={state.paper}
          onValueChange={(next) => next && state.setPaper(next as PaperId)}
          disabled={busy}
          aria-label="Kertas"
        >
          {Object.keys(PAPERS).map((id) => (
            <ToggleGroupItem key={id} value={id}>
              {id}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <Button
        onClick={state.build}
        disabled={
          busy || !state.imageSize || state.total === 0 || !state.modelsReady
        }
      >
        {busy ? state.status : "Buat lembar"}
      </Button>
      {busy && (
        <>
          {state.progress !== undefined && (
            <ProgressBar value={state.progress} />
          )}
          <Button variant="outline" onClick={state.cancel}>
            Batal
          </Button>
        </>
      )}

      {sheet && (
        <>
          <p className="text-sm text-muted-foreground">
            {state.paper} · {state.total} foto · {sheets.length} lembar. Cetak
            pada skala 100% (ukuran sebenarnya).
          </p>
          <Button onClick={state.saveSheet}>
            {sheets.length > 1 ? `Simpan lembar ${page + 1}` : "Simpan lembar"}
          </Button>
        </>
      )}

      {saved && (
        <div className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm">
          <span className="min-w-0 flex-1 break-all">Tersimpan: {saved}</span>
          <Button variant="outline" onClick={() => revealItemInDir(saved)}>
            Buka folder
          </Button>
        </div>
      )}

      {error && (
        <pre className="rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
          {error}
        </pre>
      )}
    </ToolPage>
  );
}
