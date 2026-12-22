import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CombineIcon,
  FileTextIcon,
  FileUpIcon,
  GripVerticalIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { Button } from "@/components/ui/button";
import { nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import {
  FolderField,
  moved,
  NameField,
  SaveStatus,
  sizeText,
  stemOf,
  SwitchRow,
  useDrop,
  useFolder,
  useName,
  useReorder,
  useSave,
} from "./shared";
import { Thumbnail, usePdf } from "./thumbnail";
import { PdfPage, type PageProps } from "./page";

type Info = { pages: number; paper: string; bytes: number };
type Item = Info & { id: number; path: string };

export function Merge({ shown, file, tabs }: PageProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [bookmarks, setBookmarks] = useState(true);
  const [skipBlank, setSkipBlank] = useState(false);
  const save = useSave();
  const nextId = useRef(1);
  const [name, setName] = useName(
    items.length ? `${stemOf(items[0].path)}-gabungan.pdf` : "gabungan.pdf",
  );
  const { folder, pick: pickFolder } = useFolder(items[0]?.path);

  /** Daftar berubah berarti hasil sebelumnya sudah tidak berlaku. */
  function change(update: (items: Item[]) => Item[]) {
    save.reset();
    setItems(update);
  }

  async function add(paths: string[]) {
    save.reset();
    const files = await invoke<string[]>("pdf_expand", {
      paths,
      images: false,
    });
    if (files.length === 0) {
      return save.setError("Tidak ada PDF di situ.");
    }
    const failed: string[] = [];
    for (const path of files) {
      try {
        const info = await invoke<Info>("pdf_info", { path });
        const item = { ...info, path, id: nextId.current++ };
        setItems((current) => [...current, item]);
      } catch (e) {
        failed.push(String(e));
      }
    }
    if (failed.length) save.setError(failed.join(" "));
  }

  // Berkas yang dipilih di beranda langsung masuk daftar.
  const added = useRef(false);
  useEffect(() => {
    if (file && !added.current) add([file]);
    added.current = true;
  }, []);

  async function pick() {
    const paths = await open({
      multiple: true,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (paths) await add(paths);
  }

  const dragging = useDrop(shown, add);
  const move = (from: number, to: number) =>
    change((current) => moved(current, from, to));
  const grip = useReorder(move);

  const pages = items.reduce((sum, i) => sum + i.pages, 0);
  const bytes = items.reduce((sum, i) => sum + i.bytes, 0);

  return (
    <PdfPage
      shown={shown}
      tabs={tabs}
      main={
        <section
          className={cn(
            "flex flex-1 flex-col rounded-lg border bg-card",
            items.length > 0 && dragging && "border-primary bg-soft",
          )}
        >
          {items.length === 0 ? (
            <DropZone
              icon={FileTextIcon}
              title="Seret PDF ke sini"
              hint="Satu atau beberapa berkas, atau satu folder."
              dragging={dragging}
            >
              <Button onClick={pick} className="h-9 px-5">
                Pilih PDF
              </Button>
            </DropZone>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b py-2 pr-3 pl-4 text-sm">
                <span className="flex-1 tabular-nums">
                  <b>{items.length} berkas</b>
                  <span className="text-muted-foreground">
                    {" "}
                    · {pages} halaman · {sizeText(bytes)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  onClick={() =>
                    change((current) =>
                      [...current].sort((a, b) =>
                        nameOf(a.path).localeCompare(nameOf(b.path), "id", {
                          numeric: true,
                        }),
                      ),
                    )
                  }
                >
                  Urutkan A–Z
                </Button>
                <Button variant="outline" onClick={pick}>
                  <PlusIcon />
                  Tambah PDF
                </Button>
              </div>

              <ul data-reorder-list>
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    data-reorder={index}
                    className="flex items-center gap-3 border-b py-2 pr-3 pl-2"
                  >
                    <button
                      type="button"
                      aria-label={`Seret untuk memindahkan ${nameOf(item.path)}`}
                      className="cursor-grab touch-none py-2 text-muted-foreground"
                      {...grip(index)}
                    >
                      <GripVerticalIcon className="size-4" />
                    </button>
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                      {index + 1}
                    </span>
                    <FirstPage path={item.path} />
                    <span className="min-w-0 flex-1">
                      <span
                        title={item.path}
                        className="block truncate text-sm font-semibold"
                      >
                        {nameOf(item.path)}
                      </span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {item.pages} halaman · {item.paper} ·{" "}
                        {sizeText(item.bytes)}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Naikkan"
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ChevronUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Turunkan"
                      disabled={index === items.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ChevronDownIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus ${nameOf(item.path)}`}
                      onClick={() =>
                        change((current) =>
                          current.filter((i) => i.id !== item.id),
                        )
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  </li>
                ))}
              </ul>

              <div className="m-3 flex min-h-20 flex-1 items-center justify-center gap-2 rounded-md border-2 border-dashed text-sm text-muted-foreground">
                <FileUpIcon className="size-5" />
                Seret PDF lain ke sini untuk menambah.
              </div>
            </>
          )}
        </section>
      }
    >
      <NameField id="nama-gabung" value={name} onChange={setName} />
      <SwitchRow
        label="Tambah penanda per berkas"
        hint="Tiap berkas jadi satu bab di panel penanda PDF."
        checked={bookmarks}
        onChange={setBookmarks}
      />
      <SwitchRow
        label="Lewati halaman kosong"
        hint="Halaman tanpa isi tidak ikut digabung. Hasil pindai yang tampak putih tetap ikut."
        checked={skipBlank}
        onChange={setSkipBlank}
      />
      <FolderField folder={folder} pick={pickFolder} />

      <div className="mt-auto flex flex-col gap-3">
        <SaveStatus saved={save.saved} error={save.error} />
        <Button
          disabled={save.busy || items.length === 0 || !folder}
          onClick={() =>
            save.run("pdf_merge", {
              files: items.map((i) => i.path),
              folder,
              name,
              bookmarks,
              skipBlank,
            })
          }
        >
          <CombineIcon />
          {save.busy
            ? "Menggabungkan..."
            : items.length
              ? `Gabung ${items.length} berkas`
              : "Gabung berkas"}
        </Button>
      </div>
    </PdfPage>
  );
}

function FirstPage({ path }: { path: string }) {
  const pdf = usePdf(path);
  return (
    <span className="w-9 shrink-0">
      <Thumbnail pdf={pdf} page={1} />
    </span>
  );
}
