import { plural } from "@avazal/ui/lib/text/plural";
import { isActiveInstallation } from "@/ledger/api/contract/github";
import { GITHUB_SETUP_BLOCKED } from "@/ledger/features/sources/github-setup-blocked";
import type { GitHubSetupValue } from "@/ledger/features/sources/use-github-setup";

export const githubSetupMessage = ({ state, meta }: GitHubSetupValue) => {
  if (state.block === "checking" || state.block === "failed") {
    return GITHUB_SETUP_BLOCKED[state.block];
  }
  if (meta.connections.some(isActiveInstallation)) {
    return plural(meta.connections.length, "installation");
  }
  if (meta.connections.length > 0) {
    return "No active GitHub installations";
  }
  return state.block
    ? GITHUB_SETUP_BLOCKED[state.block]
    : "No GitHub installations";
};
