const WHITESPACE = /\s+/;

export const menuScore = (text: string, search: string) => {
  const haystack = text.toLowerCase();
  const matches = search
    .toLowerCase()
    .split(WHITESPACE)
    .every((word) => haystack.includes(word));
  return matches ? 1 : 0;
};
