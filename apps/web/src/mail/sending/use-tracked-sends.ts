import { useSyncExternalStore } from "react";
import { sendTracker } from "@/mail/sending/send-tracker";

export function useTrackedSends() {
  return useSyncExternalStore(
    sendTracker.subscribe,
    sendTracker.snapshot,
    sendTracker.snapshot
  );
}
