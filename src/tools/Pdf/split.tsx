import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  LayersIcon,
  ScissorsIcon,
} from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { IconOptions } from "@/components/icon-options";
import { Button } from "@/components/ui/button";
import { nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { PdfPage, type PageProps } from "./page";
import { formatRange, parseRange } from "./range";
import {
  FolderField,
  NameField,
  SaveStatus,
  sizeText,
  stemOf,
  useDrop,
  useFolder,
  useName,
  useSave,
} from "./shared";
import { Thumbnail, usePdf } from "./thumbnail";

type Info = { pages: number; paper: string; bytes: number };
type Source = Info & { path: string };
type Mode = "pick" | "each" | "every";

const MODES = [
  { value: "pick", label: "Ambil", icon: ScissorsIcon },
  { value: "each", label: "Per halaman", icon: CopyIcon },
  { value: "every", label: "Tiap N", icon: LayersIcon },
];

export function Split({ shown, file, tabs }: PageProps) {
  const [source, setSource] = useState<Source | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("pick");
  const [every, setEvery] = useState(2);
  const save = useSave();
  const pdf = usePdf(source?.path ?? "");
  const [name, setName] = useName(
    source ? `${stemOf(source.path)}-terpilih.pdf` : "terpilih.pdf",
  );
  const { folder, pick: pickFolder } = useFolder(source?.path);

  const total = source?.pages ?? 0;
  const all = () => Array.from({ length: total }, (_, i) => i + 1);
  const invalid = parseRange(text, total) === null;

  function choose(pages: number[]) {
    save.reset();
    setPicked(pages);
    setText(formatRange(pages));
  }

  async function load(paths: string[]) {
    save.reset();
    const [path] = await invoke<string[]>("pdf_expand", {
      paths,
      images: false,
    });
    if (!path) return save.setError("Tidak ada PDF di situ.");
    try {
      const info = await invoke<Info>("pdf_info", { path });
      setSource({ ...info, path });
      setName(null);
      // Bawaannya semua halaman terpilih.
      const pages = Array.from({ length: info.pages }, (_, i) => i + 1);
      setPicked(pages);
      setText(formatRange(pages));
    } catch (e) {
      save.setError(String(e));
    }
  }

  const loaded = useRef(false);
  useEffect(() => {
    if (file && !loaded.current) load([file]);
    loaded.current = true;
  }, []);

  async function pick() {
    const path = await open({
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (path) await load([path]);
  }

  const dragging = useDrop(shown, load);

  const files =
    mode === "pick"
      ? 1
      : mode === "each"
        ? picked.length
        : Math.ceil(picked.length / every);

  return (
    <PdfPage
      shown={shown}
      tabs={tabs}
      main={
        <section
          className={cn(
            "flex flex-1 flex-col rounded-lg border bg-card",
            source && dragging && "border-primary bg-soft",
          )}
        >
          {!source ? (
            <DropZone
              icon={FileTextIcon}
              title="Seret PDF ke sini"
              hint="Satu berkas yang mau dipisah."
              dragging={dragging}
            >
              <Button onClick={pick} className="h-9 px-5">
                Pilih PDF
              </Button>
            </DropZone>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3 border-b py-3 pr-3 pl-4">
                <label htmlFor="halaman" className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Halaman
                  </span>
                  <input
                    id="halaman"
                    value={text}
                    placeholder="mis. 1-3, 7"
                    aria-invalid={invalid}
                    onChange={(e) => {
                      save.reset();
                      setText(e.target.value);
                      const pages = parseRange(e.target.value, total);
                      if (pages) setPicked(pages);
                    }}
                    className="h-9 w-56 rounded-md border bg-card px-3 text-sm aria-invalid:border-destructive"
                  />
                </label>
                <span className="flex-1 pb-2 text-sm text-muted-foreground tabular-nums">
                  {invalid ? (
                    <span className="text-destructive">
                      Pakai angka 1–{total}, mis. 1-3, 7
                    </span>
                  ) : (
                    <>
                      <b className="text-foreground">
                        {picked.length} dari {total}
                      </b>{" "}
                      halaman terpilih
                    </>
                  )}
                </span>
                <Button variant="ghost" onClick={() => choose(all())}>
                  Pilih semua
                </Button>
                <Button variant="ghost" onClick={() => choose([])}>
                  Kosongkan
                </Button>
              </div>

              <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] content-start gap-3 p-4">
                {all().map((page) => {
                  const on = picked.includes(page);
                  return (
                    <button
                      key={page}
                      type="button"
                      aria-pressed={on}
                      aria-label={`Halaman ${page}`}
                      onClick={() =>
                        choose(
                          on
                            ? picked.filter((p) => p !== page)
                            : [...picked, page].sort((a, b) => a - b),
                        )
                      }
                      className="flex min-w-0 flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          "relative block w-full rounded-md border-2 border-transparent p-1",
                          on && "border-primary bg-soft",
                        )}
                      >
                        <Thumbnail key={source.path} pdf={pdf} page={page} />
                        {on && (
                          <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <CheckIcon className="size-3" />
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "text-xs text-muted-foreground tabular-nums",
                          on && "font-semibold text-primary",
                        )}
                      >
                        {page}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t py-2 pr-3 pl-4 text-sm">
                <b className="break-all">{nameOf(source.path)}</b>
                <span className="text-muted-foreground tabular-nums">
                  {total} halaman · {source.paper} · {sizeText(source.bytes)}
                </span>
                <Button variant="ghost" className="ml-auto" onClick={pick}>
                  Ganti PDF
                </Button>
              </div>
            </>
          )}
        </section>
      }
    >
      <IconOptions
        label="Cara memisah"
        options={MODES}
        value={mode}
        onChange={(value) => {
          save.reset();
          setMode(value as Mode);
        }}
      />
      {mode === "every" && (
        <label htmlFor="tiap" className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground">
            Halaman per berkas
          </span>
          <input
            id="tiap"
            type="number"
            min={1}
            value={every}
            onChange={(e) => {
              save.reset();
              setEvery(Math.max(1, Math.floor(Number(e.target.value)) || 1));
            }}
            className="h-10 rounded-md border bg-card px-3 text-sm"
          />
        </label>
      )}
      <p className="-mt-2 text-xs text-muted-foreground">
        {mode === "pick" ? "Halaman terpilih disatukan jadi " : "Jadi "}
        <b className="text-foreground">{files} berkas</b> baru. Berkas asli
        tidak diubah.
      </p>
      <NameField id="nama-pisah" value={name} onChange={setName} />
      <FolderField folder={folder} pick={pickFolder} />

      <div className="mt-auto flex flex-col gap-3">
        <SaveStatus saved={save.saved} error={save.error} />
        <Button
          disabled={
            save.busy || !source || invalid || picked.length === 0 || !folder
          }
          onClick={() =>
            save.run("pdf_split", {
              file: source!.path,
              pages: picked,
              mode,
              every,
              folder,
              name,
            })
          }
        >
          <DownloadIcon />
          {save.busy
            ? "Menyimpan..."
            : source
              ? `Simpan ${picked.length} halaman`
              : "Simpan halaman"}
        </Button>
      </div>
    </PdfPage>
  );
}
