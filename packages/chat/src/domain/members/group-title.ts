const WHITESPACE = /\s+/;

const firstName = (name: string) => name.trim().split(WHITESPACE)[0] ?? name;

export const groupTitle = (
  names: readonly string[],
  limit = 4
): string | null => {
  const firsts = names
    .map(firstName)
    .filter((name) => name !== "")
    .toSorted((left, right) => left.localeCompare(right));
  if (firsts.length === 0) {
    return null;
  }
  const shown = firsts.slice(0, limit);
  const rest = firsts.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} +${rest}` : shown.join(", ");
};
