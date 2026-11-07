import { Kbd } from "@avazal/ui/components/kbd";
import { SidePanelContext } from "@avazal/ui/lib/state/side-panel-context";
import { use } from "react";

export function SidePanelClose({ label }: { readonly label: string }) {
  const onClose = use(SidePanelContext);
  return (
    <button
      aria-label={label}
      className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      onClick={onClose}
      type="button"
    >
      <Kbd>esc</Kbd>
    </button>
  );
}
