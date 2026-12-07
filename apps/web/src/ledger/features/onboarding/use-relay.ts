import { useSyncExternalStore } from "react";
import {
  isDismissed,
  readRelay,
  subscribe,
} from "@/ledger/features/onboarding/relay-store";

export const useRelay = () => useSyncExternalStore(subscribe, readRelay);

export const useDismissed = () => useSyncExternalStore(subscribe, isDismissed);
