import type { QueryClient, QueryKey } from "@tanstack/react-query";

interface Refresh {
  pending: boolean;
  readonly promise: Promise<void>;
}

const refreshes = new WeakMap<QueryClient, Map<string, Refresh>>();

export const invalidateChat = (client: QueryClient, queryKey: QueryKey) => {
  client.invalidateQueries({ queryKey, refetchType: "none" });
  let running = refreshes.get(client);
  if (running === undefined) {
    running = new Map();
    refreshes.set(client, running);
  }
  const entries = running;
  return Promise.all(
    client
      .getQueryCache()
      .findAll({ queryKey })
      .map((query) => {
        const filters = { queryKey: query.queryKey, exact: true };
        const existing = entries.get(query.queryHash);
        if (existing !== undefined) {
          existing.pending = true;
          return existing.promise;
        }
        if (!query.isActive()) {
          return Promise.resolve();
        }
        const refresh: Refresh = {
          pending: true,
          promise: Promise.resolve().then(async () => {
            try {
              if (query.state.fetchStatus !== "idle") {
                await client.refetchQueries(
                  { ...filters, type: "active" },
                  { cancelRefetch: false }
                );
              }
              while (refresh.pending) {
                refresh.pending = false;
                await client.invalidateQueries(filters, {
                  cancelRefetch: false,
                });
              }
            } finally {
              entries.delete(query.queryHash);
            }
          }),
        };
        entries.set(query.queryHash, refresh);
        return refresh.promise;
      })
  ).then(() => undefined);
};
