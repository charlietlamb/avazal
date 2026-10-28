import type { LoadFailure } from "@/chat/chat-data";

export const queryFailure = (query: {
  readonly data?: unknown;
  readonly error: unknown;
  readonly refetch: () => Promise<unknown>;
}): LoadFailure | null =>
  query.error == null || query.data !== undefined
    ? null
    : {
        error: query.error,
        retry: () => query.refetch().catch(() => undefined),
      };
