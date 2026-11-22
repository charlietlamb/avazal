type Listener = () => void;

export interface LiveRows {
  readonly add: (ids: readonly string[]) => void;
  readonly has: (id: string) => boolean;
  readonly show: (ids: readonly string[]) => void;
  readonly subscribe: (id: string, listener: Listener) => () => void;
}

const tables = new Set<LiveRows>();

export const createLiveRows = (): LiveRows => {
  let live = new Set<string>();
  const listeners = new Map<string, Set<Listener>>();
  const show = (ids: readonly string[]) => {
    const next = new Set(ids);
    const changed = [
      ...[...live].filter((id) => !next.has(id)),
      ...[...next].filter((id) => !live.has(id)),
    ];
    live = next;
    for (const id of changed) {
      for (const listener of listeners.get(id) ?? []) {
        listener();
      }
    }
  };
  return {
    add: (ids) => show([...live, ...ids]),
    has: (id) => live.has(id),
    show,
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
