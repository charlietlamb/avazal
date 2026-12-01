const GROUP_FROM = 3;

export const recipientLabel = (names: readonly string[]): string | null => {
  const [first, ...rest] = names;
  if (first === undefined) {
    return null;
  }
  if (names.length >= GROUP_FROM) {
    return names.join(", ");
  }
  return rest.length === 0 ? first : `${first} +${rest.length}`;
};
