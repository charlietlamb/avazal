import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import type { GitHubStatus } from "@/ledger/api/contract/github";
import { canRetireGithubWebhook } from "@/ledger/features/sources/retire-github-webhook";
import {
  githubStatusOptions,
  startGitHub,
} from "@/ledger/queries/github-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import {
  retireGithubWebhook,
  sourceKeys,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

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
  const queryClient = useQueryClient();
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const { data: session } = useSuspenseQuery(sessionOptions());
  const github = useQuery(githubStatusOptions());
  const [confirming, setConfirming] = useState(false);
  const manualWebhooks = sources.items.filter(canRetireGithubWebhook);
  const connect = useMutation({
    mutationFn: async () => {
      await Promise.all(
        manualWebhooks.map((source) => retireGithubWebhook(source.id))
      );
      return startGitHub();
    },
    onSuccess: ({ url }) => window.location.assign(url),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });

  const manager = session.role !== "member";
  return {
    state: {
      block: blockOf(github, manager),
      confirming,
      failed: connect.isError,
      manager,
      manualWebhooks: manualWebhooks.length,
      pending: connect.isPending || connect.isSuccess,
    },
    actions: {
      start: () =>
        manualWebhooks.length > 0 ? setConfirming(true) : connect.mutate(),
      confirm: async () => {
        await connect.mutateAsync();
      },
      cancel: () => setConfirming(false),
      retryStatus: () => github.refetch(),
    },
    meta: {
      connections: github.data?.connections ?? [],
    },
  };
}

export type GitHubSetupValue = ReturnType<typeof useGitHubSetup>;
