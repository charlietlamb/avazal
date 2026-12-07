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
  const ids = { slack: search.source, linear: search.organization };
  for (const provider of SETUP_PROVIDERS) {
    const outcome = search[provider];
    if (outcome !== undefined) {
      resolveStep(
        provider,
        outcome,
        provider === "github" ? undefined : ids[provider]
      );
    }
  }
  return readRelay() !== undefined;
};

export const recordGitHubReturn = (installationId: string) => {
  if (readRelay()?.stage !== "relay") {
    return false;
  }
  resolveStep("github", "connected", installationId);
  return true;
};
