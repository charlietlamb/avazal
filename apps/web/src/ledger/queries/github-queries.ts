import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import {
  GitHubStart,
  GitHubStatus,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import { showsSampleData } from "@/ledger/api/ledger";

const STATUS_REFRESH_MS = 15_000;
const githubKey = ["ledger", "github"] as const;

async function postGitHub(
  action: "status" | "start" | "disconnect",
  body: Record<string, string> = {},
  signal?: AbortSignal
) {
  const response = await fetch(`/api/ledger/v1/github/${action}`, {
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
      const response = await postGitHub("status", {}, signal);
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
    "start",
    installationId ? { installationId } : {}
  );
  return Schema.decodeUnknownSync(GitHubStart)(await response.json());
}

export const startGitHubMutation = () =>
  mutationOptions({ mutationFn: startGitHub });

export const disconnectGitHubMutation = () =>
  mutationOptions({
    mutationFn: async (installationId: string) => {
      await postGitHub("disconnect", { installationId });
    },
  });
