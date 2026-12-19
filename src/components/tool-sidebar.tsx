import { useTabs } from "@/tabs/context";
import { SETTINGS, TOOLS } from "@/tools/list";
import { cn } from "@/lib/utils";

/** Pindah antar tool tanpa membuat isi tab ini hilang. */
export function ToolSidebar({ current }: { current: string }) {
  const { focusOrOpen } = useTabs();

  return (
    <aside className="w-24 shrink-0 overflow-y-auto border-l p-2">
      <nav aria-label="Tools" className="flex min-h-full flex-col gap-2">
        {[...TOOLS, SETTINGS].map(({ path, label, icon: Icon }) => (
          <button
            key={path}
            type="button"
            aria-current={path === current ? "page" : undefined}
            onClick={() => focusOrOpen(path)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-lg border border-transparent py-3 text-center text-xs font-medium hover:bg-muted",
              path === current
                ? "border-primary bg-muted"
                : "text-muted-foreground",
              // Pengaturan diletakkan di paling bawah.
              path === SETTINGS.path && "mt-auto",
            )}
          >
            <Icon className="size-6" />
            {label}
          </button>
        ))}
      </nav>
    </aside>
  );
}
