type Listener = () => void;

export interface LiveRows {
  readonly add: (ids: readonly string[]) => void;
  readonly has: (id: string) => boolean;
  readonly subscribe: (id: string, listener: Listener) => () => void;
}

const tables = new Set<LiveRows>();

export const createLiveRows = (): LiveRows => {
  const live = new Set<string>();
  const listeners = new Map<string, Set<Listener>>();
  return {
    add: (ids) => {
      for (const id of ids) {
        if (!live.has(id)) {
          live.add(id);
          for (const listener of listeners.get(id) ?? []) {
            listener();
          }
        }
      }
    },
    has: (id) => live.has(id),
    subscribe: (id, listener) => {
      const set = listeners.get(id) ?? new Set();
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

export const trackLiveRows = (rows: LiveRows) => {
  tables.add(rows);
  return () => {
    tables.delete(rows);
  };
};

export const revealRow = (id: string) => {
  for (const rows of tables) {
    rows.add([id]);
  }
};
