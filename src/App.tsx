import { useState } from "react";
import { Button } from "@/components/ui/button";
import RemoveBackground from "./tools/RemoveBackground";
import Upscaler from "./tools/Upscaler";
import "./App.css";

const TOOLS = [
  { id: "upscaler", label: "Upscaler", Component: Upscaler },
  { id: "remove-background", label: "Hapus Latar", Component: RemoveBackground },
];

function App() {
  const [active, setActive] = useState(TOOLS[0].id);

  return (
    <main className="min-h-screen p-6">
      <nav className="mb-4 flex justify-center gap-2">
        {TOOLS.map((tool) => (
          <Button
            key={tool.id}
            variant={tool.id === active ? "default" : "outline"}
            aria-current={tool.id === active ? "page" : undefined}
            onClick={() => setActive(tool.id)}
          >
            {tool.label}
          </Button>
        ))}
      </nav>

      {/* Semua tool tetap terpasang supaya proses tidak hilang saat pindah tab. */}
      {TOOLS.map(({ id, Component }) => (
        <div key={id} hidden={id !== active}>
          <Component />
        </div>
      ))}
    </main>
  );
}

export default App;
