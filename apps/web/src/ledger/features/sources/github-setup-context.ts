import { createContext, use } from "react";
import type { GitHubSetupValue } from "@/ledger/features/sources/use-github-setup";

export const GitHubSetupContext = createContext<GitHubSetupValue | null>(null);

export function useGitHubSetupContext() {
  const value = use(GitHubSetupContext);
  if (value === null) {
    throw new Error("useGitHubSetupContext needs a GitHubSetup.Provider");
  }
  return value;
}
