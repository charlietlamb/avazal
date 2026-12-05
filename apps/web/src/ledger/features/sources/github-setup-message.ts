import { plural } from "@avazal/ui/lib/text/plural";
import { isActiveInstallation } from "@/ledger/api/contract/github";
import { GITHUB_SETUP_BLOCKED } from "@/ledger/features/sources/github-setup-blocked";
import type { GitHubSetup } from "@/ledger/features/sources/use-github-setup";

export const githubSetupMessage = ({ block, connections }: GitHubSetup) => {
  if (block === "checking" || block === "failed") {
    return GITHUB_SETUP_BLOCKED[block];
  }
  if (connections.some(isActiveInstallation)) {
    return plural(connections.length, "installation");
  }
  if (connections.length > 0) {
    return "No active GitHub installations";
  }
  return block ? GITHUB_SETUP_BLOCKED[block] : "No GitHub installations";
};
