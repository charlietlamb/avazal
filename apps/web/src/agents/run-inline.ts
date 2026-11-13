export type Inline =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "link"; readonly text: string; readonly href: string };

const TOKEN = /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BLANK_LINE = /\n{2,}/;

const tokenOf = ([, code, label, href]: RegExpMatchArray): Inline =>
  code === undefined
    ? { kind: "link", text: label ?? "", href: href ?? "" }
    : { kind: "code", text: code };

export const parseInline = (text: string): readonly Inline[] => {
  const parts: Inline[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > cursor) {
      parts.push({ kind: "text", text: text.slice(cursor, match.index) });
    }
    parts.push(tokenOf(match));
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    parts.push({ kind: "text", text: text.slice(cursor) });
  }
  return parts;
};

export const paragraphsOf = (text: string) =>
  text
    .split(BLANK_LINE)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "");
