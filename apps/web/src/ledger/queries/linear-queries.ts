import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { LinearStatus } from "@/ledger/api/contract/linear";
import { showsSampleData } from "@/ledger/api/ledger";

const linearKey = ["ledger", "linear"] as const;

export const LINEAR_CONNECT_PATH = "/api/ledger/linear/connect";

async function postLinear(
  action: "status" | "disconnect",
  body: Record<string, string> = {},
  signal?: AbortSignal
) {
  const response = await fetch(`/api/ledger/v1/linear/${action}`, {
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
      const response = await postLinear("status", {}, signal);
      return Schema.decodeUnknownSync(LinearStatus)(await response.json());
    },
    retry: false,
    staleTime: 15_000,
  });

export const disconnectLinearMutation = () =>
  mutationOptions({
    mutationFn: async (organizationId: string) => {
      await postLinear("disconnect", { organizationId });
    },
  });
