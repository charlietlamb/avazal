const CAPACITY = 200_000;

export interface TermCache<V> {
  readonly get: (key: string) => V | undefined;
  readonly set: (key: string, value: V) => V;
}

export const makeTermCache = <V>(capacity = CAPACITY): TermCache<V> => {
  let young = new Map<string, V>();
  let old = new Map<string, V>();
  const set = (key: string, value: V) => {
    young.set(key, value);
    if (young.size >= capacity / 2) {
      old = young;
      young = new Map();
    }
    return value;
  };
  return {
    set,
    get: (key) => {
      const hot = young.get(key);
      if (hot !== undefined) {
        return hot;
      }
      const cold = old.get(key);
      return cold === undefined ? undefined : set(key, cold);
    },
  };
};
