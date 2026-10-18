import type { Thread, ThreadId } from "@avazal/schema/mail";

export const step = (
  threads: readonly Thread[],
  current: ThreadId | null,
  delta: 1 | -1
): ThreadId | null => {
  if (threads.length === 0) {
    return null;
  }
  const index = threads.findIndex((thread) => thread.id === current);
  if (index === -1) {
    return threads[0]?.id ?? null;
  }
  const next = Math.min(Math.max(index + delta, 0), threads.length - 1);
  return threads[next]?.id ?? null;
};

export const successor = (
  threads: readonly Thread[],
  current: ThreadId
): ThreadId | null => {
  const index = threads.findIndex((thread) => thread.id === current);
  const remaining = threads.filter((thread) => thread.id !== current);
  return remaining[Math.min(index, remaining.length - 1)]?.id ?? null;
};

export const position = (threads: readonly Thread[], current: ThreadId) => ({
  index: threads.findIndex((thread) => thread.id === current) + 1,
  total: threads.length,
});

export const focused = (
  threads: readonly Thread[],
  cursor: ThreadId | null
): ThreadId | null =>
  threads.some((thread) => thread.id === cursor)
    ? cursor
    : (threads[0]?.id ?? null);

export const actionTarget = (
  open: ThreadId | null,
  threads: readonly Thread[],
  cursor: ThreadId | null
): ThreadId | null => open ?? focused(threads, cursor);
