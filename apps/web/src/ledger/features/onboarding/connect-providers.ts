import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  dismissFirstRun,
  startRelay,
} from "@/ledger/features/onboarding/relay-store";

export const connectProviders = (kinds: readonly Provider[]) => {
  dismissFirstRun();
  startRelay(kinds);
};
