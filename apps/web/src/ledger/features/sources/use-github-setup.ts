import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import type { GitHubStatus } from "@/ledger/api/contract/github";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export type GitHubSetupBlock = "checking" | "failed" | "unavailable" | "member";

const blockOf = (
  github: {
    readonly isPending: boolean;
    readonly data?: typeof GitHubStatus.Type;
  },
  manager: boolean
): GitHubSetupBlock | undefined => {
  if (github.isPending) {
    return "checking";
  }
  if (github.data === undefined) {
    return "failed";
  }
  if (!github.data.configured) {
    return "unavailable";
  }
  return manager ? undefined : "member";
};

export function useGitHubSetup() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const github = useQuery(githubStatusOptions());
  const manager = session.role !== "member";
  return {
    block: blockOf(github, manager),
    connections: github.data?.connections ?? [],
    manager,
    retry: () => github.refetch(),
  };
}

export type GitHubSetup = ReturnType<typeof useGitHubSetup>;
