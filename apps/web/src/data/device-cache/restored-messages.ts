import type { Query, QueryClient } from "@tanstack/react-query";

const restored = new WeakSet<Query>();

export const isRestoredMessage = (query: Query | undefined) =>
  query !== undefined && restored.has(query);

export const trackRestoredMessages = (
  client: QueryClient,
  hashes: readonly string[]
) => {
  const cache = client.getQueryCache();
  const pending = new Set<Query>();
  for (const hash of hashes) {
    const query = cache.get(hash);
    if (
      query?.queryKey[0] === "chat" &&
      query.queryKey[2] === "messages" &&
      !restored.has(query)
    ) {
      restored.add(query);
      pending.add(query);
    }
  }
  if (pending.size === 0) {
    return;
  }
  const unsubscribe = cache.subscribe((event) => {
    if (
      !(
        pending.has(event.query) &&
        (event.type === "removed" ||
          (event.type === "updated" &&
            event.action.type === "success" &&
            !event.action.manual))
      )
    ) {
      return;
    }
    restored.delete(event.query);
    pending.delete(event.query);
    if (pending.size === 0) {
      unsubscribe();
    }
  });
};
