const BLOCK_BREAK = /<\s*(br|\/?p|div|li|tr|h[1-6])\b[^>]*>/gi;
const SCRIPT_OR_STYLE = /<(script|style)\b[\s\S]*?<\/\1>/gi;
const TAG = /<[^>]+>/g;
const NUMERIC_ENTITY = /&#(x?)([0-9a-f]+);/gi;
const NAMED_ENTITY = /&(nbsp|amp|lt|gt|quot|apos|#39);/g;
const INLINE_SPACE = /[ \t ]+/g;
const BLANK_RUNS = /\n{3,}/g;

const NAMED: Readonly<Record<string, string>> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

const decodeEntities = (text: string) =>
  text
    .replace(NUMERIC_ENTITY, (_, hex: string, digits: string) =>
      String.fromCodePoint(Number.parseInt(digits, hex === "" ? 10 : 16))
    )
    .replace(NAMED_ENTITY, (_, name: string) => NAMED[name] ?? "");

export const signatureText = (html: string) =>
  decodeEntities(
    html
      .replace(SCRIPT_OR_STYLE, "")
      .replace(BLOCK_BREAK, "\n")
      .replace(TAG, "")
  )
    .split("\n")
    .map((line) => line.replace(INLINE_SPACE, " ").trim())
    .join("\n")
    .replace(BLANK_RUNS, "\n\n")
    .trim();
