import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { IconOptions } from "@/components/icon-options";
import type { ToolState } from "@/components/layout";
import { ProgressBar } from "@/components/progress-bar";
import { ToolPage } from "@/components/tool-page";
import { Button } from "@/components/ui/button";
import { AudioField } from "./audio-field";
import { LANGUAGES } from "./logics";

export default function Transcribe() {
  const {
    input,
    selectInput,
    language,
    setLanguage,
    modelReady,
    downloadModel,
    status,
    busy,
    progress,
    result,
    editText,
    saveAs,
    error,
    transcribe,
    cancel,
  } = useOutletContext<ToolState>().transcriber;
  const [copied, setCopied] = useState("");

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(text);
  }

  return (
    <ToolPage
      title="Transkrip"
      main={
        <div className="flex flex-col gap-4">
          <AudioField value={input} onChange={selectInput} disabled={busy} />

          {busy && (
            <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
              <span className="text-sm font-medium" role="status">
                {status === "downloading" && "Mengunduh model..."}
                {status === "preparing" && "Menyiapkan audio..."}
                {status === "transcribing" && "Mentranskripsi..."}
              </span>
              {status !== "preparing" && <ProgressBar value={progress} />}
            </div>
          )}

          {result && (
            <textarea
              value={result.text}
              onChange={(e) => editText(e.target.value)}
              aria-label="Hasil transkrip"
              placeholder="Tidak ada ucapan yang terdeteksi."
              className="min-h-72 w-full resize-y rounded-lg border bg-transparent p-3 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:min-h-[50vh]"
            />
          )}
        </div>
      }
    >
      <IconOptions
        label="Bahasa"
        options={LANGUAGES}
        value={language}
        onChange={setLanguage}
        disabled={busy}
      />

      {modelReady ? (
        <Button onClick={transcribe} disabled={busy || !input}>
          {busy ? "Memproses..." : "Transkripsi"}
        </Button>
      ) : (
        <div className="flex flex-col gap-2 rounded-lg border p-3">
          <p className="text-sm text-muted-foreground">
            Model suara (±490 MB) perlu diunduh sekali. Setelah itu transkripsi
            berjalan tanpa internet.
          </p>
          <Button onClick={downloadModel} disabled={busy}>
            Unduh model
          </Button>
        </div>
      )}
      {busy && (
        <Button variant="outline" onClick={cancel}>
          Batal
        </Button>
      )}

      {result && (
        <>
          <Button onClick={() => copy(result.text)}>
            {copied === result.text ? "Tersalin" : "Salin teks"}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => saveAs("txt")}>
              Simpan .txt
            </Button>
            <Button variant="outline" onClick={() => saveAs("srt")}>
              Simpan .srt
            </Button>
          </div>
        </>
      )}

      {error && (
        <pre className="max-h-48 overflow-auto rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
          {error}
        </pre>
      )}
    </ToolPage>
  );
}
