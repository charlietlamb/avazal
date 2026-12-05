const special = /[.*+?^${}()|[\]\\]/gu;

export const escapeRegex = (text: string) => text.replace(special, "\\$&");

export const memoOn = <K extends object, V>(compute: (key: K) => V) => {
  const held = new WeakMap<K, V>();
  return (key: K): V => {
    const found = held.get(key);
    if (found !== undefined) {
      return found;
    }
    const value = compute(key);
    held.set(key, value);
    return value;
  };
};
