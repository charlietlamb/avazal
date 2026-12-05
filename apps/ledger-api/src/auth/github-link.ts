import { LEDGER_GITHUB_PROVIDER_ID } from "./github-provider";
import type { LedgerAuth } from "./ledger-auth";
import { providerLink } from "./provider-link";

export const githubLink = (auth: typeof LedgerAuth.Service) =>
  providerLink(auth, LEDGER_GITHUB_PROVIDER_ID);
