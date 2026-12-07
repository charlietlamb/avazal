import {
  readRelay,
  resolveStep,
} from "@/ledger/features/onboarding/relay-store";
import { SETUP_PROVIDERS } from "@/ledger/features/sources/setup-toasts";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";

export const recordRelayReturn = (search: SourcesSearch) => {
  if (readRelay()?.stage !== "relay") {
    return false;
  }
  for (const provider of SETUP_PROVIDERS) {
    const outcome = search[provider];
    if (outcome !== undefined) {
      resolveStep(provider, outcome, search.source);
    }
  }
  return readRelay() !== undefined;
};
