type Listener = () => void;

export const createLiveRows = () => {
  let live = new Set<string>();
  const listeners = new Map<string, Set<Listener>>();
  return {
    has: (id: string) => live.has(id),
    show: (ids: Iterable<string>) => {
      const next = new Set(ids);
      const changed = new Set([...live, ...next]);
      const previous = live;
      live = next;
      for (const id of changed) {
        if (previous.has(id) !== next.has(id)) {
          for (const listener of listeners.get(id) ?? []) {
            listener();
          }
        }
      }
    },
    subscribe: (id: string, listener: Listener) => {
      const set = listeners.get(id) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(id, set);
      return () => {
        set.delete(listener);
        if (set.size === 0) {
          listeners.delete(id);
        }
      };
    },
  };
};

export type LiveRows = ReturnType<typeof createLiveRows>;
