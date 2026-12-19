import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { AudioLinesIcon } from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { Button } from "@/components/ui/button";
import { AUDIO_EXTENSIONS, nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";

type Props = {
  /** Path rekaman terpilih, atau "" bila belum ada. */
  value: string;
  onChange: (path: string) => void;
  disabled?: boolean;
};

/** Memilih rekaman lewat dialog atau seret-lepas, lengkap dengan pemutar. */
export function AudioField({ value, onChange, disabled }: Props) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  // Listener di bawah dipasang sekali, jadi butuh props yang terbaru.
  const { active: tabActive } = useTab();
  const latest = useRef({ onChange, disabled, tabActive });
  useEffect(() => {
    latest.current = { onChange, disabled, tabActive };
  });

  async function select(path: string) {
    setError("");
    try {
      await invoke("allow_media", { path });
      latest.current.onChange(path);
    } catch (e) {
      setError(String(e));
    }
  }

  async function pick() {
    const path = await open({
      filters: [{ name: "Audio atau video", extensions: AUDIO_EXTENSIONS }],
    });
    if (path) await select(path);
  }

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      const { tabActive, disabled } = latest.current;
      const active = tabActive && !disabled;
      if (payload.type === "enter") setDragging(active);
      if (payload.type === "leave") setDragging(false);
      if (payload.type === "drop") {
        setDragging(false);
        if (active && payload.paths.length > 0) select(payload.paths[0]);
      }
    });

    return () => {
      unlisten.then((stop) => stop());
    };
    // Fungsi di atas hanya membaca ref dan setter, jadi aman dipasang sekali.
  }, []);

  return (
    <div className={cn("flex flex-col gap-2", !value && "flex-1")}>
      <div
        className={cn(
          "flex flex-col rounded-lg border bg-card transition-colors",
          !value && "flex-1",
          value && dragging && "border-primary bg-soft",
        )}
      >
        {!value ? (
          <DropZone
            icon={AudioLinesIcon}
            title="Seret rekaman ke sini"
            hint="Audio atau video: MP3, M4A, WAV, MP4, dan lainnya."
            dragging={dragging}
          >
            <Button onClick={pick} disabled={disabled} className="h-9 px-5">
              Pilih rekaman
            </Button>
          </DropZone>
        ) : (
          <div className="flex flex-col gap-2 p-3">
            <audio controls src={convertFileSrc(value)} className="w-full" />
            <div className="flex items-center gap-3 px-1 text-sm">
              <span className="min-w-0 flex-1 font-semibold break-all">
                {nameOf(value)}
              </span>
              <Button variant="ghost" onClick={pick} disabled={disabled}>
                Ganti rekaman
              </Button>
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
