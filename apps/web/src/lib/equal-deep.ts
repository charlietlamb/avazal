type Plain = Readonly<Record<string, unknown>>;

const isPlain = (value: unknown): value is Plain => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const shareArray = (held: readonly unknown[], next: readonly unknown[]) => {
  const shared = next.map((value, index) => shareDeep(held[index], value));
  return held.length === next.length &&
    shared.every((value, index) => value === held[index])
    ? held
    : shared;
};

const sharePlain = (held: Plain, next: Plain) => {
  const keys = Object.keys(next);
  const shared: Record<string, unknown> = {};
  let same = Object.keys(held).length === keys.length;
  for (const key of keys) {
    const kept = Object.hasOwn(held, key);
    const value = shareDeep(kept ? held[key] : undefined, next[key]);
    shared[key] = value;
    same &&= kept && value === held[key];
  }
  return same ? held : shared;
};

export const shareDeep = (held: unknown, next: unknown): unknown => {
  if (Object.is(held, next)) {
    return held;
  }
  if (held instanceof Date && next instanceof Date) {
    return Object.is(held.getTime(), next.getTime()) ? held : next;
  }
  if (Array.isArray(held) && Array.isArray(next)) {
    return shareArray(held, next);
  }
  if (isPlain(held) && isPlain(next)) {
    return sharePlain(held, next);
  }
  return next;
};

export const equalDeep = (left: unknown, right: unknown): boolean =>
  shareDeep(left, right) === left;
