import { isMac } from "@avazal/ui/hooks/use-shortcut";
import { NEVER_CHANGES } from "@avazal/ui/lib/external-store";
import { useSyncExternalStore } from "react";

export function useMetaKeyLabel() {
  return useSyncExternalStore(
    NEVER_CHANGES,
    () => (isMac() ? "⌘" : "Ctrl"),
    () => "Ctrl"
  );
}
