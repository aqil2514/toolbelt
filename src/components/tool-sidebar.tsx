import { HouseIcon } from "lucide-react";
import { HOME, useTabs } from "@/tabs/context";
import { SETTINGS, TOOLS } from "@/tools/list";
import { cn } from "@/lib/utils";

const ITEMS = [
  { path: HOME, label: "Beranda", icon: HouseIcon },
  ...TOOLS,
  SETTINGS,
];

/** Pindah antar tool tanpa membuat isi tab ini hilang. */
export function ToolSidebar({ current }: { current: string }) {
  const { focusOrOpen } = useTabs();

  return (
    <aside className="w-17 shrink-0 overflow-y-auto border-r bg-card py-3">
      <nav aria-label="Tools" className="flex min-h-full flex-col gap-1.5">
        {ITEMS.map(({ path, label, icon: Icon }) => (
          <button
            key={path}
            type="button"
            title={label}
            aria-label={label}
            aria-current={path === current ? "page" : undefined}
            onClick={() => focusOrOpen(path)}
            className={cn(
              "relative mx-3 flex size-11 shrink-0 items-center justify-center rounded-lg",
              path === current
                ? "bg-soft text-primary before:absolute before:inset-y-2.5 before:-left-3 before:w-[3px] before:rounded-r before:bg-primary"
                : "text-muted-foreground hover:bg-muted",
              // Pengaturan diletakkan di paling bawah.
              path === SETTINGS.path && "mt-auto",
            )}
          >
            <Icon className="size-5" />
          </button>
        ))}
      </nav>
    </aside>
  );
}
