interface Identified {
  readonly id: string;
}

export interface ThreadPosition {
  readonly index: number;
  readonly next: string | null;
  readonly previous: string | null;
  readonly total: number;
}

export const threadPosition = (
  threads: readonly Identified[],
  threadId: string | null
): ThreadPosition => {
  const at = threads.findIndex((thread) => thread.id === threadId);
  const nextIndex = at === -1 ? 0 : at + 1;
  return {
    index: at + 1,
    total: threads.length,
    next: threads[nextIndex]?.id ?? null,
    previous: at > 0 ? (threads[at - 1]?.id ?? null) : null,
  };
};

export const step = (
  items: readonly Identified[],
  current: string | null,
  delta: 1 | -1
): string | null => {
  const index = items.findIndex((item) => item.id === current);
  if (index === -1) {
    return items[0]?.id ?? null;
  }
  const next = Math.min(Math.max(index + delta, 0), items.length - 1);
  return items[next]?.id ?? null;
};

export const successor = (
  items: readonly Identified[],
  current: string
): string | null => {
  const index = items.findIndex((item) => item.id === current);
  const remaining = items.filter((item) => item.id !== current);
  return (
    remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.id ?? null
  );
};

export const focused = (
  items: readonly Identified[],
  cursor: string | null
): string | null =>
  items.some((item) => item.id === cursor) ? cursor : (items[0]?.id ?? null);

export const actionTarget = (
  open: string | null,
  items: readonly Identified[],
  cursor: string | null
): string | null =>
  open ?? (items.some((item) => item.id === cursor) ? cursor : null);
