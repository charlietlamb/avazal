import { KbdKeys } from "@avazal/ui/components/kbd";
import { FLOATING_BAR_BUTTON, FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { demoCatalogueQuery } from "@/demo/demo-api";
import { DEMO_SHORTCUT, useDemoShortcut } from "@/demo/use-demo-shortcut";
import { DemoPanel } from "./demo-panel";

export function DemoPanelHost() {
  const { open, close } = useDemoShortcut();
  const catalogue = useQuery({ ...demoCatalogueQuery, enabled: open });
  if (!(open && catalogue.data)) {
    return null;
  }
  return (
    <aside
      aria-label="Demo triggers"
      className={cn(
        FLOATING_SURFACE,
        "fixed right-4 bottom-4 z-50 w-80 overflow-hidden rounded-xl"
      )}
    >
      <header className="flex h-10 items-center gap-2 border-border-subtle border-b pr-1.5 pl-3">
        <h2 className="flex-1 font-medium text-ink text-label">
          Demo triggers
        </h2>
        <KbdKeys keys={DEMO_SHORTCUT} />
        <button
          aria-label="Hide demo triggers"
          className={FLOATING_BAR_BUTTON}
          onClick={close}
          type="button"
        >
          <XIcon />
        </button>
      </header>
      <DemoPanel catalogue={catalogue.data} />
    </aside>
  );
}
