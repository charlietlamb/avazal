const WATCH_MS = 120_000;

export const makeThreadActionWatch = (clock: () => number) => {
  const until = new Map<string, number>();

  return {
    acted: (threadId: string) => {
      until.set(threadId, clock() + WATCH_MS);
    },
    watches: (threadId: string) => {
      const watched = (until.get(threadId) ?? 0) > clock();
      if (!watched) {
        until.delete(threadId);
      }
      return watched;
    },
  };
};

export const threadActionWatch = makeThreadActionWatch(() => Date.now());
