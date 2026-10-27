import { isMac } from "@avazal/ui/hooks/use-shortcut";
import { NEVER_CHANGES } from "@avazal/ui/lib/external-store";
import type { ModKey } from "@avazal/ui/lib/key-glyphs";
import { useSyncExternalStore } from "react";

export function useMetaKeyLabel() {
  return useSyncExternalStore<ModKey>(
    NEVER_CHANGES,
    () => (isMac() ? "⌘" : "Ctrl"),
    () => "Ctrl"
  );
}
