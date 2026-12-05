import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { LinearStatus, LinearTeamPage } from "@/ledger/api/contract/linear";
import { showsSampleData } from "@/ledger/api/ledger";

const linearKey = ["ledger", "linear"] as const;

export const LINEAR_CONNECT_PATH = "/api/ledger/linear/connect";

async function postLinear(
  action:
    | "linear/status"
    | "linear/disconnect"
    | "sources.linear.teams.list"
    | "sources.linear.teams.set",
  body: Record<string, string | boolean> = {},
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
    throw new Error(`Linear ${action} failed`);
  }
  return response;
}

export const linearStatusOptions = () =>
  queryOptions({
    queryKey: linearKey,
    queryFn: async ({ signal }) => {
      if (showsSampleData) {
        return { configured: false, connections: [] };
      }
      const response = await postLinear("linear/status", {}, signal);
      return Schema.decodeUnknownSync(LinearStatus)(await response.json());
    },
    retry: false,
    staleTime: 15_000,
  });

export const disconnectLinearMutation = () =>
  mutationOptions({
    mutationFn: async (organizationId: string) => {
      await postLinear("linear/disconnect", { organizationId });
    },
  });

export const linearTeamsOptions = (organizationId: string) =>
  queryOptions({
    queryKey: [...linearKey, "teams", organizationId],
    queryFn: async ({ signal }) => {
      const response = await postLinear(
        "sources.linear.teams.list",
        { organizationId },
        signal
      );
      return Schema.decodeUnknownSync(LinearTeamPage)(await response.json());
    },
  });

export interface LinearTeamChoice {
  readonly name: string;
  readonly selected: boolean;
  readonly team: string;
}

export const setLinearTeamMutation = (organizationId: string) =>
  mutationOptions({
    mutationKey: [...linearKey, "teams", organizationId, "set"],
    mutationFn: async ({ team, selected }: LinearTeamChoice) => {
      await postLinear("sources.linear.teams.set", {
        organizationId,
        team,
        selected,
      });
    },
  });
