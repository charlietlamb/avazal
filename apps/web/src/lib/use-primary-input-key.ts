import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { togglePrimaryInput } from "@/lib/primary-input";

export function usePrimaryInputKey() {
  useKeymap(
    { "mod+i": () => togglePrimaryInput(document) },
    { capture: true, stop: true }
  );
}
