import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";

const EXTENSIONS = [
  "mp3",
  "wav",
  "m4a",
  "mp4",
  "ogg",
  "opus",
  "flac",
  "aac",
  "webm",
];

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
      filters: [{ name: "Audio atau video", extensions: EXTENSIONS }],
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
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "flex min-h-32 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-4 text-center transition-colors",
          dragging && "border-primary bg-muted",
        )}
      >
        {value && (
          <audio controls src={convertFileSrc(value)} className="w-full" />
        )}
        <span className="text-sm break-all text-muted-foreground">
          {value
            ? value.split(/[\\/]/).pop()
            : "Seret rekaman audio atau video ke sini"}
        </span>
        <Button variant="outline" onClick={pick} disabled={disabled}>
          {value ? "Ganti rekaman" : "Pilih rekaman"}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
