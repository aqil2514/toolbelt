import { useEffect } from "react";
import { HouseIcon, LoaderCircleIcon, PlusIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SETTINGS, TOOLS } from "@/tools/list";
import { HOME, useTabs, type Tab } from "./context";
import { WindowControls } from "./window-controls";

const PAGES = [
  { path: HOME, label: "Beranda", icon: HouseIcon },
  ...TOOLS,
  SETTINGS,
];

/** "Upscaler", lalu "Upscaler (2)" untuk tab kedua dengan tool yang sama. */
function titleOf(tab: Tab, tabs: Tab[]) {
  const { label } = PAGES.find((p) => p.path === tab.path)!;
  const number =
    tabs.filter((t) => t.path === tab.path).findIndex((t) => t.id === tab.id) +
    1;
  return number > 1 ? `${label} (${number})` : label;
}

/** Deretan tab yang sekaligus menjadi bilah judul jendela. */
export function TabBar() {
  const { tabs, activeId, running, activate, add, close, step } = useTabs();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "t") add();
      else if (key === "w") close(activeId);
      else if (key === "tab") step(event.shiftKey ? -1 : 1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeId, add, close, step]);

  return (
    // data-tauri-drag-region hanya berlaku pada elemen itu sendiri, jadi
    // dipasang di bilah dan di ruang kosongnya untuk menggeser jendela.
    <header
      data-tauri-drag-region
      className="flex h-11 shrink-0 items-end bg-bar select-none"
    >
      <div role="tablist" className="flex min-w-0 items-end gap-1 pl-2">
        {tabs.map((tab) => {
          const Icon = PAGES.find((p) => p.path === tab.path)!.icon;
          const title = titleOf(tab, tabs);
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              // Klik tombol tengah menutup tab.
              onAuxClick={(e) => e.button === 1 && close(tab.id)}
              className={cn(
                "flex h-9 w-56 min-w-0 items-center rounded-t-md pr-1 text-sm",
                active
                  ? "bg-background font-semibold"
                  : "text-muted-foreground hover:bg-background/60",
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={title}
                onClick={() => activate(tab.id)}
                className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 text-left"
              >
                {running.has(tab.id) ? (
                  <LoaderCircleIcon className="size-4 shrink-0 animate-spin" />
                ) : (
                  <Icon className="size-4 shrink-0" />
                )}
                <span className="truncate">{title}</span>
              </button>
              <button
                type="button"
                aria-label={`Tutup ${title}`}
                onClick={() => close(tab.id)}
                className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-foreground/10"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        aria-label="Tab baru"
        title="Tab baru (Ctrl+T)"
        onClick={add}
        className="mb-1 ml-1 flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-foreground/10"
      >
        <PlusIcon className="size-4" />
      </button>

      <div data-tauri-drag-region className="h-full min-w-8 flex-1" />
      <WindowControls />
    </header>
  );
}
