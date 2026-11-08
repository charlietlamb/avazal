import { isMac } from "@avazal/ui/lib/keyboard/platform";
import { NEVER_CHANGES } from "@avazal/ui/lib/state/external-store";
import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import { useSyncExternalStore } from "react";

export function useMetaKeyLabel() {
  return useSyncExternalStore<ModKey>(
    NEVER_CHANGES,
    () => (isMac() ? "⌘" : "Ctrl"),
    () => "Ctrl"
  );
}
