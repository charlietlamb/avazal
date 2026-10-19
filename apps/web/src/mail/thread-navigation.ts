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
