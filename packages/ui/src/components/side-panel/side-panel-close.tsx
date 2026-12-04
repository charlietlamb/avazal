import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { SidePanelContext } from "@avazal/ui/lib/state/side-panel-context";
import { use } from "react";

export function SidePanelClose({ label }: { readonly label: string }) {
  const onClose = use(SidePanelContext);
  return (
    <button
      aria-label={label}
      className={`rounded outline-none ${FOCUS_RING}`}
      onClick={onClose}
      type="button"
    >
      <Kbd>esc</Kbd>
    </button>
  );
}
