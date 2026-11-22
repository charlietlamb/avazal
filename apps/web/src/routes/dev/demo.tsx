import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { DemoPanel } from "@/components/dev/demo/demo-panel";
import { demoCatalogueQuery } from "@/demo/demo-api";

const SANDBOX_OFF =
  "Demo triggers need the demo stack (bun run demo:up) with DEV_SANDBOX=true.";

export const Route = createFileRoute("/dev/demo")({
  component: DemoPreview,
});

function DemoPreview() {
  const catalogue = useQuery(demoCatalogueQuery);
  return (
    <main className="mx-auto flex w-full max-w-100 flex-col gap-3 p-6">
      <h1 className="font-medium text-ink text-sm">Demo triggers</h1>
      {catalogue.data ? (
        <div className={cn(FLOATING_SURFACE, "overflow-hidden rounded-xl")}>
          <DemoPanel catalogue={catalogue.data} />
        </div>
      ) : (
        <p className="text-ink-muted text-label">
          {catalogue.isPending ? "Loading…" : SANDBOX_OFF}
        </p>
      )}
    </main>
  );
}
