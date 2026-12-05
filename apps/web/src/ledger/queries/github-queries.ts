import type { GithubScope } from "@avazal/ledger/schema/github-scope";
import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import {
  GitHubRepoPage,
  GitHubStart,
  GitHubStatus,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import { showsSampleData } from "@/ledger/api/ledger";

const STATUS_REFRESH_MS = 15_000;
const githubKey = ["ledger", "github"] as const;

async function postGitHub(
  action:
    | "github/status"
    | "github/start"
    | "github/disconnect"
    | "sources.github.repos.list"
    | "sources.github.repos.set"
    | "sources.github.scope.set",
  body: Readonly<Record<string, unknown>> = {},
  signal?: AbortSignal
) {
  const response = await fetch(`/api/ledger/v1/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    throw new Error(`GitHub ${action} failed`);
  }
  return response;
}

export const githubStatusOptions = () =>
  queryOptions({
    queryKey: githubKey,
    queryFn: async ({ signal }) => {
      if (showsSampleData) {
        return { configured: false, connections: [] };
      }
      const response = await postGitHub("github/status", {}, signal);
      return Schema.decodeUnknownSync(GitHubStatus)(await response.json());
    },
    retry: false,
    staleTime: STATUS_REFRESH_MS,
    refetchInterval: ({ state }) =>
      state.data?.connections.some(isActiveInstallation)
        ? STATUS_REFRESH_MS
        : false,
  });

export async function startGitHub(installationId?: string) {
  const response = await postGitHub(
    "github/start",
    installationId ? { installationId } : {}
  );
  return Schema.decodeUnknownSync(GitHubStart)(await response.json());
}

export const startGitHubMutation = () =>
  mutationOptions({ mutationFn: startGitHub });

export const disconnectGitHubMutation = () =>
  mutationOptions({
    mutationFn: async (installationId: string) => {
      await postGitHub("github/disconnect", { installationId });
    },
  });

export const githubReposOptions = (installationId: string) =>
  queryOptions({
    queryKey: [...githubKey, "repos", installationId],
    queryFn: async ({ signal }) => {
      const response = await postGitHub(
        "sources.github.repos.list",
        { installationId },
        signal
      );
      return Schema.decodeUnknownSync(GitHubRepoPage)(await response.json());
    },
  });

export interface GitHubRepoChoice {
  readonly name: string;
  readonly repo: string;
  readonly selected: boolean;
}

export const setGitHubRepoMutation = (installationId: string) =>
  mutationOptions({
    mutationKey: [...githubKey, "repos", installationId, "set"],
    mutationFn: async ({ repo, selected }: GitHubRepoChoice) => {
      await postGitHub("sources.github.repos.set", {
        installationId,
        repo,
        selected,
      });
    },
  });

export const setGitHubScopeMutation = (installationId: string) =>
  mutationOptions({
    mutationKey: [...githubKey, "scope", installationId, "set"],
    mutationFn: async (scope: GithubScope) => {
      await postGitHub("sources.github.scope.set", { installationId, scope });
    },
  });
