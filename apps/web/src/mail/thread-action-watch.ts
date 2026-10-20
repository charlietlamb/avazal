const WATCH_MS = 120_000;

export const makeThreadActionWatch = (clock: () => number) => {
  const until = new Map<string, number>();

  const watches = (threadId: string) => (until.get(threadId) ?? 0) > clock();

  return {
    acted: (threadId: string) => {
      until.set(threadId, clock() + WATCH_MS);
    },
    watches,
    watching: () => {
      for (const threadId of until.keys()) {
        if (!watches(threadId)) {
          until.delete(threadId);
        }
      }
      return until.size > 0;
    },
  };
};

export const threadActionWatch = makeThreadActionWatch(() => Date.now());
