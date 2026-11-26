import type { ExternalId } from "@avazal/schema/chat/ids";
import { useEffect } from "react";
import { createStore, useStore } from "@/lib/storage/external-store";

const requested = createStore<ExternalId | null>(null);

export const focusThreadComposer = (rootId: ExternalId) =>
  requested.set(rootId);

export function useThreadFocus(rootId: ExternalId | null, focus: () => void) {
  const wanted = useStore(requested, (id) => id !== null && id === rootId);
  useEffect(() => {
    if (wanted) {
      requested.set(null);
      focus();
    }
  }, [wanted, focus]);
}
