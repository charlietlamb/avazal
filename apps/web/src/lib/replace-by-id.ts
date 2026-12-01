interface Identified {
  readonly id: unknown;
}

export const replaceById = <T extends Identified>(
  list: readonly T[],
  id: T["id"],
  update: (item: T) => T
): T[] => list.map((item) => (item.id === id ? update(item) : item));

export const upsertById = <T extends Identified>(
  list: readonly T[],
  next: T,
  merge: (current: T) => T = () => next
): T[] =>
  list.some((item) => item.id === next.id)
    ? replaceById(list, next.id, merge)
    : [...list, next];
