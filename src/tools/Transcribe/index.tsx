import { useState } from "react";
import { IconOptions } from "@/components/icon-options";
import { useTabTask } from "@/tabs/context";
import { ProgressBar } from "@/components/progress-bar";
import { ModelDownload } from "@/components/model-download";
import { ToolPage } from "@/components/tool-page";
import { Button } from "@/components/ui/button";
import { AudioField } from "./audio-field";
import {
  ModeSwitch,
  QueueControls,
  QueueList,
  useQueue,
} from "@/components/queue";
import { LANGUAGES, useTranscribe } from "./logics";

export default function Transcribe() {
  const {
    input,
    selectInput,
    language,
    setLanguage,
    model,
    status,
    busy,
    progress,
    result,
    editText,
    saveAs,
    error,
    transcribe,
    cancel,
  } = useTranscribe();
  useTabTask(busy, cancel);
  const [copied, setCopied] = useState("");
  const [mode, setMode] = useState<"satu" | "banyak">("satu");
  const queue = useQueue("transkrip");
  // Pengaturan antrean terkunci selama antrean berjalan.
  const locked = busy || (mode === "banyak" && queue.running);

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(text);
  }

  return (
    <ToolPage
      title="Transkrip"
      description="Ubah rekaman menjadi teks atau subtitle."
      note="Rekaman tidak diunggah ke internet."
      main={
        <>
          <ModeSwitch value={mode} onChange={setMode} />
          {mode === "banyak" ? (
            <QueueList queue={queue} />
          ) : (
            <>
              <AudioField
                value={input}
                onChange={selectInput}
                disabled={busy}
              />

              {busy && (
                <div className="flex flex-col gap-2 rounded-lg border bg-card p-4">
                  <span className="text-sm font-medium" role="status">
                    {status === "preparing" && "Menyiapkan audio..."}
                    {status === "transcribing" && "Mentranskripsi..."}
                  </span>
                  {status === "transcribing" && (
                    <ProgressBar value={progress} />
                  )}
                </div>
              )}

              {result && (
                <textarea
                  value={result.text}
                  onChange={(e) => editText(e.target.value)}
                  aria-label="Hasil transkrip"
                  placeholder="Tidak ada ucapan yang terdeteksi."
                  className="min-h-60 w-full flex-1 resize-none rounded-lg border bg-card p-3 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              )}
            </>
          )}
        </>
      }
    >
      <IconOptions
        label="Bahasa"
        options={LANGUAGES}
        value={language}
        onChange={setLanguage}
        disabled={locked}
      />

      <ModelDownload model={model} name="Model suara (±490 MB)" />
      {mode === "banyak" ? (
        <QueueControls
          queue={queue}
          settings={{ bahasa: language }}
          defaultSuffix=""
          extension="txt dan .srt"
          ready={model.ready === true}
        />
      ) : (
        <>
          <Button
            onClick={transcribe}
            disabled={busy || !input || !model.ready}
          >
            {busy ? "Memproses..." : "Transkripsi"}
          </Button>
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
        </>
      )}
    </ToolPage>
  );
}
