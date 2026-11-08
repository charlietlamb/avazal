import { NEVER_CHANGES } from "@avazal/ui/lib/state/external-store";
import { now } from "@avazal/ui/lib/time/now";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { useSyncExternalStore } from "react";

export function useShortAge(value: Date) {
  return useSyncExternalStore(
    NEVER_CHANGES,
    () => shortAge(value, new Date(now())),
    () => null
  );
}
