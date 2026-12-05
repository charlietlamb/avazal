const HEADER = /^[^:\n]{3,80}:\s*/u;
const SEPARATOR = /\s*;\s*|\n+/u;
const BULLET = /^[-*•]\s*/u;
const SPACE = /\s+/u;
const MIN_WORDS = 3;

export const partsOf = (text: string): string[] => {
  const header = HEADER.exec(text);
  if (!header) {
    return [];
  }
  const parts = text
    .slice(header[0].length)
    .split(SEPARATOR)
    .map((part) => part.replace(BULLET, "").trim())
    .filter((part) => part.split(SPACE).length >= MIN_WORDS);
  return parts.length >= 2 ? parts : [];
};
