import { useState } from "react";
import { CombineIcon, ImageIcon, ScissorsIcon } from "lucide-react";
import { extensionOf, IMAGE_EXTENSIONS } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";
import { Images } from "./images";
import { Merge } from "./merge";
import { Split } from "./split";

const FUNCTIONS = [
  { id: "gabung", label: "Gabung", icon: CombineIcon },
  { id: "pisah", label: "Pisah", icon: ScissorsIcon },
  { id: "gambar", label: "Gambar ke PDF", icon: ImageIcon },
] as const;

type Id = (typeof FUNCTIONS)[number]["id"];

export default function Pdf() {
  const { file, mode } = useTab();
  // Berkas dari beranda menentukan fungsi yang dibuka pertama.
  const image = file ? IMAGE_EXTENSIONS.includes(extensionOf(file)) : false;
  const [current, setCurrent] = useState<Id>(
    image ? "gambar" : mode === "pisah" ? "pisah" : "gabung",
  );
  // Berkas itu hanya diberikan ke fungsi yang dibuka pertama.
  const [initial] = useState(current);

  const tabs = (
    <nav aria-label="Fungsi PDF" className="flex gap-1 border-b">
      {FUNCTIONS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? "page" : undefined}
          onClick={() => setCurrent(id)}
          className={cn(
            "-mb-px flex h-10 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold text-muted-foreground",
            id === current && "border-primary text-primary",
          )}
        >
          <Icon className="size-4" />
          {label}
        </button>
      ))}
    </nav>
  );

  const props = (id: Id) => ({
    shown: current === id,
    file: initial === id ? file : undefined,
    tabs,
  });

  return (
    <>
      <Merge {...props("gabung")} />
      <Split {...props("pisah")} />
      <Images {...props("gambar")} />
    </>
  );
}
