import { NEVER_CHANGES } from "@avazal/ui/lib/external-store";
import { now } from "@avazal/ui/lib/now";
import { shortAge } from "@avazal/ui/lib/relative-time";
import { useSyncExternalStore } from "react";

export function useShortAge(value: Date) {
  return useSyncExternalStore(
    NEVER_CHANGES,
    () => shortAge(value, new Date(now())),
    () => null
  );
}
