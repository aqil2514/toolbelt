import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { confirm } from "@tauri-apps/plugin-dialog";

export const HOME = "/";

/**
 * `file` = berkas yang dipilih di beranda, langsung dibuka oleh tool-nya.
 * `mode` = fungsi yang dipilih di sana, untuk tool yang punya beberapa.
 */
export type Tab = { id: number; path: string; file?: string; mode?: string };

type Cancel = () => unknown;

type Tabs = {
  tabs: Tab[];
  activeId: number;
  /** Tab yang sedang memproses, beserta cara membatalkannya. */
  running: ReadonlyMap<number, Cancel>;
  activate: (id: number) => void;
  /** Tab baru berisi beranda. */
  add: () => void;
  close: (id: number) => Promise<void>;
  /** Mengganti isi satu tab, dipakai beranda. */
  navigate: (id: number, path: string, file?: string, mode?: string) => void;
  /** Pindah ke tab yang berisi `path`, atau buka tab baru. */
  focusOrOpen: (path: string) => void;
  /** Berpindah ke tab sebelah; 1 = kanan, -1 = kiri. */
  step: (direction: 1 | -1) => void;
  report: (id: number, cancel: Cancel | null) => void;
};

const TabsContext = createContext<Tabs | null>(null);

export function TabsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({
    tabs: [{ id: 1, path: HOME }],
    activeId: 1,
  });
  const [running, setRunning] = useState<ReadonlyMap<number, Cancel>>(
    new Map(),
  );
  const nextId = useRef(2);
  const runningRef = useRef(running);
  runningRef.current = running;

  const report = useCallback((id: number, cancel: Cancel | null) => {
    setRunning((current) => {
      if (!cancel && !current.has(id)) return current;
      const next = new Map(current);
      if (cancel) next.set(id, cancel);
      else next.delete(id);
      return next;
    });
  }, []);

  const actions = useMemo(() => {
    const open = (path: string) => {
      const id = nextId.current++;
      setState((s) => ({ tabs: [...s.tabs, { id, path }], activeId: id }));
    };

    return {
      activate: (id: number) => setState((s) => ({ ...s, activeId: id })),
      add: () => open(HOME),
      navigate: (id: number, path: string, file?: string, mode?: string) =>
        setState((s) => ({
          ...s,
          tabs: s.tabs.map((t) =>
            t.id === id ? { id, path, file, mode } : t,
          ),
        })),
      focusOrOpen: (path: string) => {
        const id = nextId.current++;
        setState((s) => {
          const existing = s.tabs.find((t) => t.path === path);
          if (existing) return { ...s, activeId: existing.id };
          return { tabs: [...s.tabs, { id, path }], activeId: id };
        });
      },
      step: (direction: 1 | -1) =>
        setState((s) => {
          const index = s.tabs.findIndex((t) => t.id === s.activeId);
          const next = (index + direction + s.tabs.length) % s.tabs.length;
          return { ...s, activeId: s.tabs[next].id };
        }),
      close: async (id: number) => {
        const cancel = runningRef.current.get(id);
        if (cancel) {
          const sure = await confirm(
            "Tab ini masih memproses. Tutup dan batalkan?",
            { title: "Tutup tab", kind: "warning" },
          );
          if (!sure) return;
          await runningRef.current.get(id)?.();
        }
        setState((s) => {
          const index = s.tabs.findIndex((t) => t.id === id);
          if (index < 0) return s;
          const tabs = s.tabs.filter((t) => t.id !== id);
          // Menutup tab terakhir menutup jendela, seperti File Explorer.
          if (tabs.length === 0) {
            getCurrentWindow().close();
            return s;
          }
          const activeId =
            s.activeId === id
              ? tabs[Math.min(index, tabs.length - 1)].id
              : s.activeId;
          return { tabs, activeId };
        });
      },
    };
  }, []);

  return (
    <TabsContext.Provider value={{ ...state, ...actions, running, report }}>
      {children}
    </TabsContext.Provider>
  );
}

export function useTabs() {
  return useContext(TabsContext)!;
}

/** Tab tempat komponen ini berada. */
export const TabContext = createContext<{
  id: number;
  active: boolean;
  file?: string;
  mode?: string;
}>({ id: 0, active: true });

export const useTab = () => useContext(TabContext);

/** Memberi tahu deretan tab bahwa tool di tab ini sedang memproses. */
export function useTabTask(busy: boolean, cancel: Cancel = () => {}) {
  const { id } = useTab();
  const { report } = useTabs();
  const latest = useRef(cancel);
  latest.current = cancel;

  useEffect(() => {
    report(id, busy ? () => latest.current() : null);
    return () => report(id, null);
  }, [id, busy, report]);
}
