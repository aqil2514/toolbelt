import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  FileTextIcon,
  FileUpIcon,
  GripVerticalIcon,
  ImageIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { IconOptions } from "@/components/icon-options";
import { Button } from "@/components/ui/button";
import { useImageSize } from "@/components/use-image-size";
import { IMAGE_EXTENSIONS, nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";
import { PdfPage, type PageProps } from "./page";
import {
  FolderField,
  isPasted,
  moved,
  NameField,
  SaveStatus,
  stemOf,
  SwitchRow,
  useDrop,
  useFolder,
  useName,
  useReorder,
  useSave,
} from "./shared";

type Item = { id: number; path: string };

const PAPERS = [
  { value: "a4", label: "A4" },
  { value: "letter", label: "Letter" },
  { value: "fit", label: "Sesuai gambar" },
];
const DIRECTIONS = [
  { value: "auto", label: "Otomatis" },
  { value: "portrait", label: "Tegak" },
  { value: "landscape", label: "Mendatar" },
];
const MARGINS = [
  { value: "none", label: "Tanpa" },
  { value: "small", label: "Kecil" },
  { value: "medium", label: "Sedang" },
];

const KEY = "rounded border border-b-2 px-1.5 font-mono text-xs";

export function Images({ shown, file, tabs }: PageProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [paper, setPaper] = useState("a4");
  const [orientation, setOrientation] = useState("auto");
  const [margin, setMargin] = useState("small");
  const [compact, setCompact] = useState(false);
  const save = useSave();
  const nextId = useRef(1);
  // Gambar tempelan tidak punya nama dan folder asal yang berarti.
  const first = items.find((i) => !isPasted(i.path))?.path;
  const [name, setName] = useName(
    first ? `${stemOf(first)}.pdf` : "gambar.pdf",
  );
  const { folder, pick: pickFolder } = useFolder(first);

  function change(update: (items: Item[]) => Item[]) {
    save.reset();
    setItems(update);
  }

  async function add(paths: string[]) {
    save.reset();
    const files = await invoke<string[]>("pdf_expand", { paths, images: true });
    if (files.length === 0) {
      return save.setError("Tidak ada gambar JPG, PNG, atau WebP di situ.");
    }
    try {
      for (const path of files) await invoke("allow_preview", { path });
      const added = files.map((path) => ({ path, id: nextId.current++ }));
      setItems((current) => [...current, ...added]);
    } catch (e) {
      save.setError(String(e));
    }
  }

  const added = useRef(false);
  useEffect(() => {
    if (file && !added.current) add([file]);
    added.current = true;
  }, []);

  async function pick() {
    const paths = await open({
      multiple: true,
      filters: [{ name: "Gambar", extensions: IMAGE_EXTENSIONS }],
    });
    if (paths) await add(paths);
  }

  // Listener tempel dipasang sekali, jadi butuh nilai yang terbaru.
  const { active } = useTab();
  const latest = useRef({ on: false, add });
  useEffect(() => {
    latest.current = { on: active && shown, add };
  });

  useEffect(() => {
    async function onPaste(event: ClipboardEvent) {
      const image = [...(event.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (!image || !latest.current.on) return;
      event.preventDefault();
      try {
        const bytes = new Uint8Array(await image.arrayBuffer());
        await latest.current.add([await invoke<string>("save_pasted", bytes)]);
      } catch (e) {
        save.setError(String(e));
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const dragging = useDrop(shown, add);
  const move = (from: number, to: number) =>
    change((current) => moved(current, from, to));
  const grip = useReorder(move);

  /** Pengaturan berubah berarti hasil sebelumnya sudah tidak berlaku. */
  const option =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      save.reset();
      set(value);
    };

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
              icon={ImageIcon}
              title="Seret gambar ke sini"
              hint={
                <>
                  JPG, PNG, atau WebP. Bisa juga tempel dengan{" "}
                  <kbd className={KEY}>Ctrl</kbd> <kbd className={KEY}>V</kbd>
                </>
              }
              dragging={dragging}
            >
              <Button onClick={pick} className="h-9 px-5">
                Pilih gambar
              </Button>
            </DropZone>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b py-2 pr-3 pl-4 text-sm">
                <span className="flex-1">
                  <b>{items.length} gambar</b>
                  <span className="text-muted-foreground">
                    {" "}
                    · jadi {items.length} halaman
                  </span>
                </span>
                <Button variant="outline" onClick={pick}>
                  <PlusIcon />
                  Tambah gambar
                </Button>
              </div>

              <ul
                data-reorder-list
                className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] content-start gap-3 p-4"
              >
                {items.map((item, index) => (
                  <Card
                    key={item.id}
                    path={item.path}
                    index={index}
                    handle={{
                      ...grip(index),
                      // Untuk papan ketik: panah kiri dan kanan.
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === "ArrowLeft") move(index, index - 1);
                        if (e.key === "ArrowRight") move(index, index + 1);
                      },
                    }}
                    onRemove={() =>
                      change((current) =>
                        current.filter((i) => i.id !== item.id),
                      )
                    }
                  />
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2 text-sm text-muted-foreground">
                <FileUpIcon className="size-4" />
                Seret gambar lain ke sini, atau tempel dengan{" "}
                <kbd className={KEY}>Ctrl</kbd> <kbd className={KEY}>V</kbd>
              </div>
            </>
          )}
        </section>
      }
    >
      <IconOptions
        label="Ukuran kertas"
        options={PAPERS}
        value={paper}
        onChange={option(setPaper)}
      />
      <IconOptions
        label="Arah"
        options={DIRECTIONS}
        value={orientation}
        onChange={option(setOrientation)}
        // Halaman "Sesuai gambar" sudah sebentuk dengan gambarnya.
        disabled={paper === "fit"}
      />
      <IconOptions
        label="Margin"
        options={MARGINS}
        value={margin}
        onChange={option(setMargin)}
      />
      <SwitchRow
        label="Hemat ukuran"
        hint="Kecilkan gambar ke 150 dpi."
        checked={compact}
        onChange={option(setCompact)}
      />
      <NameField id="nama-gambar" value={name} onChange={setName} />
      <FolderField folder={folder} pick={pickFolder} />

      <div className="mt-auto flex flex-col gap-3">
        <SaveStatus saved={save.saved} error={save.error} />
        <Button
          disabled={save.busy || items.length === 0 || !folder}
          onClick={() =>
            save.run("pdf_from_images", {
              files: items.map((i) => i.path),
              folder,
              name,
              options: { paper, orientation, margin, compact },
            })
          }
        >
          <FileTextIcon />
          {save.busy
            ? "Membuat PDF..."
            : items.length
              ? `Buat PDF, ${items.length} halaman`
              : "Buat PDF"}
        </Button>
      </div>
    </PdfPage>
  );
}

function Card({
  path,
  index,
  handle,
  onRemove,
}: {
  path: string;
  index: number;
  handle: React.ButtonHTMLAttributes<HTMLButtonElement>;
  onRemove: () => void;
}) {
  const url = convertFileSrc(path);
  const size = useImageSize(url);
  const overlay =
    "flex size-7 items-center justify-center rounded-md bg-black/65 text-white";

  return (
    <li
      data-reorder={index}
      className="flex min-w-0 flex-col overflow-hidden rounded-md border"
    >
      <div className="relative h-36 bg-muted">
        <img
          src={url}
          alt=""
          draggable={false}
          loading="lazy"
          className="size-full object-contain"
        />
        <span className="absolute top-2 left-2 flex size-6 items-center justify-center rounded-full bg-black/65 text-xs font-semibold text-white">
          {index + 1}
        </span>
        <span className="absolute top-1.5 right-1.5 flex gap-1">
          <button
            type="button"
            aria-label={`Pindahkan ${nameOf(path)}`}
            className={cn(overlay, "cursor-grab touch-none")}
            {...handle}
          >
            <GripVerticalIcon className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Hapus ${nameOf(path)}`}
            onClick={onRemove}
            className={overlay}
          >
            <XIcon className="size-3.5" />
          </button>
        </span>
      </div>
      <div className="px-2.5 py-2">
        <div title={path} className="truncate text-sm font-semibold">
          {nameOf(path)}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {size ? `${size.width} × ${size.height}` : " "}
        </div>
      </div>
    </li>
  );
}
