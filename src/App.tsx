import type { ComponentType } from "react";
import { ToolSidebar } from "./components/tool-sidebar";
import { UpdateNotice } from "./components/update-notice";
import Home from "./pages/home";
import Settings from "./pages/settings";
import { HOME, TabContext, TabsProvider, useTabs } from "./tabs/context";
import { TabBar } from "./tabs/tab-bar";
import PasFoto from "./tools/PasFoto";
import Pdf from "./tools/Pdf";
import RemoveBackground from "./tools/RemoveBackground";
import Transcribe from "./tools/Transcribe";
import UnduhMedia from "./tools/UnduhMedia";
import Upscaler from "./tools/Upscaler";
import { cn } from "./lib/utils";
import "./App.css";

const PAGES: Record<string, ComponentType> = {
  [HOME]: Home,
  "/upscaler": Upscaler,
  "/remove-background": RemoveBackground,
  "/transcribe": Transcribe,
  "/pas-foto": PasFoto,
  "/unduh-media": UnduhMedia,
  "/pdf": Pdf,
  "/settings": Settings,
};

function Panels() {
  const { tabs, activeId } = useTabs();

  return tabs.map(({ id, path, file, mode }) => {
    const Page = PAGES[path];
    const active = id === activeId;
    return (
      // Semua tab tetap terpasang supaya isi dan prosesnya tidak hilang.
      <TabContext.Provider key={id} value={{ id, active, file, mode }}>
        <div
          role="tabpanel"
          className={cn("min-h-0 flex-1", active ? "flex" : "hidden")}
        >
          <ToolSidebar current={path} />
          <main className="min-w-0 flex-1 overflow-y-auto p-6">
            <Page />
          </main>
        </div>
      </TabContext.Provider>
    );
  });
}

function App() {
  return (
    <TabsProvider>
      <div className="flex h-screen flex-col">
        <TabBar />
        <Panels />
        <UpdateNotice />
      </div>
    </TabsProvider>
  );
}

export default App;
