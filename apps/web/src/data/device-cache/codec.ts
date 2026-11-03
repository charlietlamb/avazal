const DATE_TAG = "$date";

class NotPlainData extends Error {}

const isPlain = (value: object) => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function replace(this: unknown, key: string, value: unknown) {
  const original = (this as Record<string, unknown>)[key];
  if (original instanceof Date) {
    return { [DATE_TAG]: original.toISOString() };
  }
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !isPlain(value)
  ) {
    throw new NotPlainData();
  }
  return value;
}

const revive = (_key: string, value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  DATE_TAG in value &&
  Object.keys(value).length === 1
    ? new Date((value as Record<typeof DATE_TAG, string>)[DATE_TAG])
    : value;

export const encodeData = (value: unknown): string | null => {
  try {
    return JSON.stringify(value, replace) ?? null;
  } catch {
    return null;
  }
};

export const decodeData = (text: string): unknown => JSON.parse(text, revive);
