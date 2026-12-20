import { useState, type ClipboardEvent } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  CheckIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  DownloadIcon,
  FolderIcon,
  FolderOpenIcon,
  ImageIcon,
  ImagesIcon,
  LinkIcon,
  LoaderCircleIcon,
  LockIcon,
  MusicIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  ScanSearchIcon,
  SlidersHorizontalIcon,
  SquareIcon,
  TriangleAlertIcon,
  VideoIcon,
  XIcon,
} from "lucide-react";
import { CompareSlider } from "@/components/compare-slider";
import { DownloaderSetup } from "@/components/downloader-setup";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { IMAGE_EXTENSIONS, extensionOf, nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTabTask } from "@/tabs/context";
import { composableFor, TOOLS } from "@/tools/list";
import { acceptsOf, toolOf, useUnduhMedia, type UnduhMedia } from "./logics";
import { DownloadSettings, StepSettingsPanel } from "./settings";
import type { Info, LinkItem } from "./types";

const VIDEO_EXTENSIONS = ["mp4", "webm", "mkv", "mov"];
const AUDIO_EXTENSIONS = ["mp3", "m4a", "wav", "ogg", "opus", "flac", "aac"];
const PREVIEW_IMAGES = [...IMAGE_EXTENSIONS, "gif", "avif"];

function duration(seconds: number) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function describe(info: Info) {
  const kind = { image: "Gambar", video: "Video", audio: "Suara" }[info.kind];
  const parts = [info.count > 1 ? `${info.count} ${kind.toLowerCase()}` : kind];
  if (info.extension) parts.push(info.extension.toUpperCase());
  if (info.duration) parts.push(duration(info.duration));
  if (info.kind === "video" && info.heights[0])
    parts.push(`sampai ${info.heights[0]}p`);
  return parts.join(" · ");
}

function KindIcon({ info }: { info: Info | null }) {
  const Icon = !info
    ? LinkIcon
    : info.kind === "image"
      ? info.count > 1
        ? ImagesIcon
        : ImageIcon
      : info.kind === "video"
        ? VideoIcon
        : MusicIcon;
  return <Icon className="size-3.5 shrink-0" />;
}

/** Nama-nama langkah sebuah link, mis. Unduh > Hapus Latar > Upscaler. */
function Chain({ item }: { item: LinkItem }) {
  const names = ["Unduh", ...item.steps.map((s) => toolOf(s).label)];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs">
      {names.map((name, index) => {
        const done = item.results[index] !== undefined;
        const running = item.current === index && item.status === "running";
        const failed = item.status === "failed" && item.errorStep === index;
        const Icon = failed
          ? TriangleAlertIcon
          : done
            ? CheckIcon
            : running
              ? LoaderCircleIcon
              : CircleDashedIcon;
        return (
          <span key={name} className="flex items-center gap-1">
            {index > 0 && (
              <ChevronRightIcon className="size-3 text-muted-foreground/60" />
            )}
            <span
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-0.5 whitespace-nowrap",
                failed
                  ? "bg-destructive/10 text-destructive"
                  : running
                    ? "bg-soft font-semibold text-primary"
                    : done
                      ? "bg-green-600/10 text-green-700 dark:text-green-400"
                      : "bg-muted text-muted-foreground",
              )}
            >
              <Icon className={cn("size-3", running && "animate-spin")} />
              {name}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function Status({ item }: { item: LinkItem }) {
  if (item.status === "running" && item.current !== null) {
    const name =
      item.current === 0 ? "Mengunduh" : toolOf(item.steps[item.current - 1]).label;
    return (
      <div className="flex w-36 flex-col gap-1 text-right text-sm">
        <span className="font-semibold">
          {name} {Math.round(item.progress)}%
        </span>
        <ProgressBar value={item.progress} />
      </div>
    );
  }
  const [text, tone] = item.checking
    ? ["Memeriksa...", "text-muted-foreground"]
    : item.infoError
      ? ["Tidak terbaca", "text-destructive"]
      : item.status === "done"
        ? ["Selesai", "font-semibold text-green-700 dark:text-green-400"]
        : item.status === "failed"
          ? ["Gagal", "font-semibold text-destructive"]
          : item.status === "queued"
            ? ["Menunggu", "text-muted-foreground"]
            : item.info
              ? ["Siap", "font-semibold"]
              : ["Menunggu yt-dlp", "text-muted-foreground"];
  return <span className={cn("w-36 text-right text-sm", tone)}>{text}</span>;
}

function LinkRow({ item, state }: { item: LinkItem; state: UnduhMedia }) {
  const selected = state.selected?.id === item.id;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => state.select(item.id)}
      onKeyDown={(e) => e.key === "Enter" && state.select(item.id)}
      className={cn(
        "flex h-14 shrink-0 cursor-pointer items-center gap-3 rounded-md px-2",
        selected ? "bg-soft ring-1 ring-primary/25" : "hover:bg-muted",
      )}
    >
      {item.info?.thumbnail ? (
        <img
          src={item.info.thumbnail}
          alt=""
          referrerPolicy="no-referrer"
          className="size-10 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
          <KindIcon info={item.info} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 lg:flex-row lg:items-center lg:gap-3">
        <span className="truncate text-sm font-semibold lg:w-64 lg:shrink-0">
          {item.info?.title ?? item.url.replace(/^https?:\/\/(www\.)?/, "")}
        </span>
        <span className="hidden w-40 shrink-0 items-center gap-1.5 text-xs text-muted-foreground xl:flex">
          <KindIcon info={item.info} />
          {item.info ? describe(item.info) : item.url.split("/")[2]}
        </span>
        <Chain item={item} />
      </div>
      <Status item={item} />
      <button
        type="button"
        aria-label="Hapus link"
        className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-40"
        disabled={state.busy}
        onClick={(e) => {
          e.stopPropagation();
          state.remove(item.id);
        }}
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

function TopCard({ state }: { state: UnduhMedia }) {
  const [text, setText] = useState("");

  function add(value = text) {
    if (state.add(value)) setText("");
  }

  function paste(e: ClipboardEvent<HTMLInputElement>) {
    // Beberapa link sekaligus (satu per baris) langsung ditambahkan.
    const pasted = e.clipboardData.getData("text");
    if (/\s/.test(pasted.trim())) {
      e.preventDefault();
      add(pasted);
    }
  }

  async function pickFolder() {
    const path = await open({ directory: true, defaultPath: state.folder });
    if (path) state.setFolder(path);
  }

  const runnable = state.items.filter((i) => i.info && i.status !== "done");

  return (
    <section className="flex shrink-0 flex-col gap-3 rounded-lg border bg-card p-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="flex h-10 flex-1 items-center gap-2 rounded-md border px-3 focus-within:ring-2 focus-within:ring-ring/50">
          <LinkIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={paste}
            placeholder="Tempel link, boleh beberapa sekaligus (satu per baris)"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <Button type="submit" variant="outline" className="h-10">
          <PlusIcon />
          Tambah
        </Button>
      </form>

      <DownloaderSetup tools={state.tools} />

      {state.items.length > 0 && (
        // Paling banyak dua baris terlihat; sisanya digulir.
        <div className="flex max-h-[7.25rem] flex-col gap-1 overflow-y-auto">
          {state.items.map((item) => (
            <LinkRow key={item.id} item={item} state={state} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <span className="text-xs font-semibold text-muted-foreground">
          Simpan ke
        </span>
        <span className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md bg-muted px-3 text-sm sm:max-w-80">
          <FolderIcon className="size-4 shrink-0" />
          <span className="truncate" title={state.folder}>
            {state.folder || "Belum dipilih"}
          </span>
        </span>
        <Button
          variant="outline"
          className="h-10"
          onClick={pickFolder}
          disabled={state.busy}
        >
          Ganti
        </Button>
        <span className="flex-1" />
        <Button
          className="h-10 min-w-44"
          onClick={state.start}
          disabled={
            state.busy || !state.tools.ready || !state.folder || runnable.length === 0
          }
        >
          {state.busy ? (
            <LoaderCircleIcon className="animate-spin" />
          ) : (
            <PlayIcon />
          )}
          {state.busy
            ? "Berjalan..."
            : runnable.length > 1
              ? `Mulai ${runnable.length} link`
              : "Mulai"}
        </Button>
        <Button
          variant="outline"
          className="h-10"
          onClick={state.stop}
          disabled={!state.busy}
        >
          <SquareIcon />
          Hentikan
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <LockIcon className="size-3.5 shrink-0" />
        Untuk konten sendiri atau yang memang boleh diunduh. Konten berproteksi
        DRM tidak didukung.
      </p>
    </section>
  );
}

/** Pratinjau satu berkas menurut jenisnya. */
function FilePreview({ path }: { path: string }) {
  const ext = extensionOf(path);
  const src = convertFileSrc(path);
  if (PREVIEW_IMAGES.includes(ext))
    return (
      <img
        src={src}
        alt=""
        className="mx-auto max-h-full max-w-full rounded-lg object-contain"
      />
    );
  if (VIDEO_EXTENSIONS.includes(ext))
    return <video src={src} controls className="mx-auto max-h-full max-w-full rounded-lg" />;
  if (AUDIO_EXTENSIONS.includes(ext))
    return <audio src={src} controls className="w-full" />;
  return <p className="text-sm text-muted-foreground">{nameOf(path)}</p>;
}

function Files({ files }: { files: string[] }) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {files.map((file) => (
        <li key={file} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate" title={file}>
            {nameOf(file)}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => revealItemInDir(file)}
          >
            <FolderOpenIcon />
            Lihat di folder
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-48 flex-1 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

/** Berkas gambar terakhir sebelum langkah `step`, untuk dibandingkan. */
function previousImage(item: LinkItem, step: number) {
  for (let i = step - 1; i >= 0; i--) {
    const file = item.results[i]?.files.find((f) =>
      PREVIEW_IMAGES.includes(extensionOf(f)),
    );
    if (file) return file;
  }
  return null;
}

function StepPreview({ item, step, state }: { item: LinkItem; step: number; state: UnduhMedia }) {
  const result = item.results[step];
  const running = item.status === "running" && item.current === step;
  const failed = item.status === "failed" && item.errorStep === step;
  const tool = step > 0 ? toolOf(item.steps[step - 1]) : null;

  const body = (() => {
    if (failed)
      return (
        <Placeholder>
          <TriangleAlertIcon className="size-6 text-destructive" />
          <span className="text-destructive">{item.error}</span>
          {step === 0 && (
            <Button
              variant="outline"
              onClick={state.tools.update}
              disabled={state.tools.installing || state.busy}
            >
              <RefreshCwIcon />
              {state.tools.installing ? "Memperbarui..." : "Perbarui yt-dlp"}
            </Button>
          )}
        </Placeholder>
      );
    if (running)
      return (
        <Placeholder>
          <LoaderCircleIcon className="size-6 animate-spin" />
          <span>
            {step === 0 ? "Mengunduh..." : `${tool!.label} sedang berjalan...`}
          </span>
          <div className="w-64">
            <ProgressBar value={item.progress} />
          </div>
        </Placeholder>
      );
    if (result && tool?.composable === "transkrip")
      return (
        <pre className="flex-1 overflow-auto rounded-lg border bg-background p-3 font-sans text-sm whitespace-pre-wrap">
          {result.text || "Transkrip kosong."}
        </pre>
      );
    if (result && result.files.length > 0) {
      const after = result.files[0];
      const before = step > 0 ? previousImage(item, step) : null;
      if (before && PREVIEW_IMAGES.includes(extensionOf(after)))
        return (
          <CompareSlider
            key={after}
            before={convertFileSrc(before)}
            after={convertFileSrc(after)}
            afterLabel={tool!.label}
            fill
          />
        );
      return (
        <div className="flex min-h-48 flex-1 items-center justify-center">
          <FilePreview path={after} />
        </div>
      );
    }
    if (result)
      return <Placeholder>{result.note ?? "Langkah ini tidak menghasilkan berkas."}</Placeholder>;
    if (step === 0 && item.info?.thumbnail)
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <img
            src={item.info.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            className="max-h-72 max-w-full rounded-lg object-contain"
          />
          <span className="text-sm text-muted-foreground">
            Pratinjau dari situsnya. Tekan Mulai untuk mengunduh.
          </span>
        </div>
      );
    if (step === 0 && item.infoError)
      return (
        <Placeholder>
          <TriangleAlertIcon className="size-6 text-destructive" />
          <span className="text-destructive">{item.infoError}</span>
          <Button variant="outline" onClick={() => state.check(item)}>
            Periksa ulang
          </Button>
        </Placeholder>
      );
    return (
      <Placeholder>
        {step === 0
          ? item.checking
            ? "Memeriksa link..."
            : "Hasil unduhan tampil di sini."
          : `Hasil ${tool!.label} tampil di sini setelah dijalankan.`}
      </Placeholder>
    );
  })();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {body}
      {result?.note && result.files.length > 0 && (
        <p className="text-xs text-muted-foreground">{result.note}</p>
      )}
      {result && result.files.length > 0 && <Files files={result.files} />}
    </div>
  );
}

/** Kiri: tab per langkah (sekaligus cara berpindah langkah) dan pratinjaunya. */
function PreviewCard({ state }: { state: UnduhMedia }) {
  const item = state.selected;
  if (!item)
    return (
      <section className="flex min-h-0 flex-col overflow-y-auto rounded-lg border bg-card p-3">
        <Placeholder>
          <DownloadIcon className="size-6" />
          Tempel link di atas untuk mulai. Hasil tiap langkah tampil di sini.
        </Placeholder>
      </section>
    );

  const tabs = [
    { label: "Unduhan", icon: DownloadIcon },
    ...item.steps.map((s) => ({ label: toolOf(s).label, icon: toolOf(s).icon })),
  ];

  return (
    <section className="flex min-h-0 flex-col rounded-lg border bg-card">
      <div role="tablist" className="flex shrink-0 gap-1 overflow-x-auto overflow-y-hidden border-b px-3">
        {tabs.map(({ label, icon: Icon }, index) => {
          const done = item.results[index] !== undefined;
          const running = item.status === "running" && item.current === index;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={state.tab === index}
              onClick={() => state.setTab(index)}
              className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
                state.tab === index
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
              {running ? (
                <span className="rounded-full bg-soft px-1.5 text-xs font-semibold text-primary tabular-nums">
                  {Math.round(item.progress)}%
                </span>
              ) : (
                done && <CheckIcon className="size-3.5 text-green-600" />
              )}
            </button>
          );
        })}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
        <StepPreview item={item} step={state.tab} state={state} />
      </div>
    </section>
  );
}

/** Kanan: pilih alat (dari jenis berkas), lalu pengaturan tab yang dipilih. */
function ConfigCard({ state }: { state: UnduhMedia }) {
  const item = state.selected;
  const disabled = state.busy;
  const accepts = item ? acceptsOf(item) : null;
  const offered = accepts ? composableFor(accepts) : [];
  const manual = accepts
    ? TOOLS.filter((t) => t.accepts === accepts && t.composable === null)
    : [];
  const kindLabel = item?.info
    ? `${{ image: "gambar", video: "video", audio: "suara" }[item.info.kind]}${item.info.extension ? ` ${item.info.extension.toUpperCase()}` : ""}`
    : null;
  const step = item && state.tab > 0 ? item.steps[state.tab - 1] : null;

  return (
    <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-lg border bg-card p-4 [&_[data-slot=button][data-size=default]]:h-10">
      <header>
        <h2 className="flex items-center gap-2 font-bold">
          <SlidersHorizontalIcon className="size-4" />
          Konfigurasi
        </h2>
        <p className="text-xs text-muted-foreground">
          Untuk link dan tab langkah yang dipilih.
        </p>
      </header>

      {!item ? (
        <p className="text-sm text-muted-foreground">Belum ada link.</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              1. Alat yang dipakai
            </span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ScanSearchIcon className="size-3.5" />
              {kindLabel ? (
                <>
                  Terdeteksi <b className="text-foreground">{kindLabel}</b>
                </>
              ) : (
                "Menunggu hasil pemeriksaan link."
              )}
            </span>
            <div className="flex flex-wrap gap-2">
              {offered.map((tool) => {
                const on = item.steps.includes(tool.composable!);
                const order = item.steps.indexOf(tool.composable!) + 1;
                return (
                  <button
                    key={tool.path}
                    type="button"
                    aria-pressed={on}
                    disabled={disabled}
                    onClick={() => state.toggleStep(item.id, tool.composable!)}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm font-semibold disabled:opacity-50",
                      on ? "border-primary bg-soft" : "hover:bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded border",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50",
                      )}
                    >
                      {on && <CheckIcon className="size-3" strokeWidth={3} />}
                    </span>
                    <tool.icon className="size-4" />
                    {tool.label}
                    {on && (
                      <span className="rounded-full bg-primary/10 px-1.5 text-xs text-primary">
                        {order}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {manual.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {manual.map((t) => t.label).join(", ")} tidak bisa dirangkai
                karena perlu diatur manual.
              </p>
            )}
            {item.info && offered.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Belum ada alat untuk jenis berkas ini.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold text-muted-foreground">
              2. Pengaturan {step ? toolOf(step).label : "Unduhan"}
            </span>
            {step ? (
              <StepSettingsPanel
                key={step}
                step={step}
                item={item}
                disabled={disabled}
                onChange={(change) => state.configure(item.id, change)}
              />
            ) : (
              <DownloadSettings
                item={item}
                disabled={disabled}
                onChange={(change) => state.configure(item.id, change)}
                onBrowser={(browser) => state.setBrowser(item.id, browser)}
                onRecheck={() => state.check({ ...item })}
              />
            )}
          </div>
        </>
      )}
    </aside>
  );
}

export default function UnduhMedia() {
  const state = useUnduhMedia();
  useTabTask(state.busy, state.stop);

  return (
    // Halaman tidak digulir: atas, kiri, dan kanan punya gulirnya sendiri.
    <div className="flex h-full min-h-0 flex-col gap-4">
      <header className="shrink-0">
        <h1 className="text-xl font-bold tracking-tight">Unduh Media</h1>
        <p className="text-sm text-muted-foreground">
          Ambil gambar, video, atau suara dari link, lalu proses sekalian.
        </p>
      </header>
      <TopCard state={state} />
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-5">
        <PreviewCard state={state} />
        {/* key: pindah link atau tab menggulir panel kembali ke atas. */}
        <ConfigCard key={`${state.selected?.id}-${state.tab}`} state={state} />
      </div>
    </div>
  );
}
