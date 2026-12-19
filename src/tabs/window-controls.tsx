import { useEffect, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { CopyIcon, MinusIcon, SquareIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function Control({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex h-full w-12 items-center justify-center hover:bg-foreground/10 [&_svg]:size-4",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Pengganti tombol bawaan Windows, karena bilah judulnya dimatikan. */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const window = getCurrentWindow();
    const check = () => window.isMaximized().then(setMaximized);
    check();
    const unlisten = window.onResized(check);
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  return (
    <div className="flex h-full shrink-0">
      <Control label="Kecilkan" onClick={() => getCurrentWindow().minimize()}>
        <MinusIcon />
      </Control>
      <Control
        label={maximized ? "Pulihkan" : "Perbesar"}
        onClick={() => getCurrentWindow().toggleMaximize()}
      >
        {maximized ? (
          <CopyIcon className="-scale-x-100" />
        ) : (
          <SquareIcon className="size-3.5!" />
        )}
      </Control>
      <Control
        label="Tutup"
        onClick={() => getCurrentWindow().close()}
        className="hover:bg-red-600 hover:text-white"
      >
        <XIcon />
      </Control>
    </div>
  );
}
