import { Link } from "react-router-dom";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SETTINGS, TOOLS } from "@/tools/list";

export default function Home() {
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4 sm:grid-cols-2">
      {TOOLS.map((tool) => (
        <Link key={tool.path} to={tool.path} className="rounded-xl">
          <Card className="h-full transition-colors hover:bg-muted">
            <CardHeader>
              <CardTitle className="text-lg">{tool.label}</CardTitle>
              <CardDescription>{tool.description}</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ))}
      <Button variant="ghost" asChild className="justify-self-center sm:col-span-2">
        <Link to={SETTINGS.path}>
          <SETTINGS.icon />
          {SETTINGS.label}
        </Link>
      </Button>
    </div>
  );
}
