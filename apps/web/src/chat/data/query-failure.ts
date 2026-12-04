import { useState } from "react";
import type { LoadFailure } from "@/chat/data/chat-data";

interface FailureSource {
  readonly data?: unknown;
  readonly error: unknown;
  readonly failureReason?: unknown;
  readonly refetch: () => Promise<unknown>;
}

const failureOf = (query: FailureSource, error: unknown): LoadFailure => ({
  error,
  retry: () => query.refetch().catch(() => undefined),
});

export const queryFailure = (query: FailureSource): LoadFailure | null =>
  query.error == null || query.data !== undefined
    ? null
    : failureOf(query, query.error);

export function useSettledFailure(
  query: FailureSource,
  scope: string
): LoadFailure | null {
  const [settled, setSettled] = useState<{
    readonly error: unknown;
    readonly scope: string;
  } | null>(null);
  const kept = settled?.scope === scope ? settled.error : null;
  if (query.data !== undefined) {
    if (settled !== null) {
      setSettled(null);
    }
    return null;
  }
  const failed = query.error ?? query.failureReason ?? null;
  if (failed !== null && failed !== kept) {
    setSettled({ error: failed, scope });
  }
  const error = failed ?? kept;
  return error == null ? null : failureOf(query, error);
}
