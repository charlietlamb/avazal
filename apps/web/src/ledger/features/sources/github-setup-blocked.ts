import type { GitHubSetupBlock } from "@/ledger/features/sources/use-github-setup";

export const GITHUB_SETUP_BLOCKED: Record<GitHubSetupBlock, string> = {
  checking: "Checking GitHub App status…",
  failed: "Couldn’t check GitHub App status.",
  unavailable: "GitHub App setup isn’t available.",
  member: "A workspace admin can connect GitHub.",
};
