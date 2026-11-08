export const makeInflight = <A>() => {
  const running = new Map<string, Promise<A>>();

  const run = (key: string, start: () => Promise<A>) => {
    const existing = running.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const started: Promise<A> = start().finally(() => {
      if (running.get(key) === started) {
        running.delete(key);
      }
    });
    running.set(key, started);
    return started;
  };

  return { clear: () => running.clear(), run };
};
