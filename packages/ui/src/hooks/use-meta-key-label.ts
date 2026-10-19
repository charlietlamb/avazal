import { isMac } from "@avazal/ui/hooks/use-shortcut";
import { NEVER_CHANGES } from "@avazal/ui/lib/external-store";
import { useSyncExternalStore } from "react";

type MetaKeyLabel = "⌘" | "Ctrl";

export function useMetaKeyLabel() {
  return useSyncExternalStore<MetaKeyLabel>(
    NEVER_CHANGES,
    () => (isMac() ? "⌘" : "Ctrl"),
    () => "Ctrl"
  );
}
