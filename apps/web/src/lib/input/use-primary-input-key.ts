import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { togglePrimaryInput } from "@/lib/input/primary-input";

export function usePrimaryInputKey() {
  useKeymap(
    { "mod+i": () => togglePrimaryInput(document) },
    { capture: true, stop: true }
  );
}
