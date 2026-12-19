import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTab, useTabs } from "@/tabs/context";
import { SETTINGS, TOOLS } from "@/tools/list";

export default function Home() {
  const { id } = useTab();
  const { navigate } = useTabs();

  return (
    <div className="mx-auto grid w-full max-w-xl gap-4 sm:grid-cols-2">
      {TOOLS.map((tool) => (
        <button
          key={tool.path}
          type="button"
          onClick={() => navigate(id, tool.path)}
          className="rounded-xl text-left"
        >
          <Card className="h-full transition-colors hover:bg-muted">
            <CardHeader>
              <CardTitle className="text-lg">{tool.label}</CardTitle>
              <CardDescription>{tool.description}</CardDescription>
            </CardHeader>
          </Card>
        </button>
      ))}
      <Button
        variant="ghost"
        className="justify-self-center sm:col-span-2"
        onClick={() => navigate(id, SETTINGS.path)}
      >
        <SETTINGS.icon />
        {SETTINGS.label}
      </Button>
    </div>
  );
}
