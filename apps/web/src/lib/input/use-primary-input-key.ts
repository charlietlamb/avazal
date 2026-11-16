import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { togglePrimaryInput } from "@/lib/input/primary-input";
import { focusedPaneCard } from "@/panes/pane-store";

export function usePrimaryInputKey() {
  useKeymap(
    {
      "mod+i": () =>
        togglePrimaryInput(document, focusedPaneCard() ?? document),
    },
    { capture: true, stop: true }
  );
}
