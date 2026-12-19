import { NavLink } from "react-router-dom";
import { SETTINGS, TOOLS } from "@/tools/list";
import { cn } from "@/lib/utils";

/** Pindah antar tool tanpa kembali ke beranda. */
export function ToolSidebar() {
  return (
    <aside className="sticky top-0 h-screen w-24 shrink-0 overflow-y-auto border-l p-2">
      <nav aria-label="Tools" className="flex min-h-full flex-col gap-2">
        {[...TOOLS, SETTINGS].map(({ path, label, icon: Icon }) => (
          // NavLink menambah aria-current="page" pada tool yang sedang dibuka.
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-1.5 rounded-lg border border-transparent py-3 text-center text-xs font-medium hover:bg-muted",
                isActive
                  ? "border-primary bg-muted"
                  : "text-muted-foreground",
                // Pengaturan diletakkan di paling bawah.
                path === SETTINGS.path && "mt-auto",
              )
            }
          >
            <Icon className="size-6" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
