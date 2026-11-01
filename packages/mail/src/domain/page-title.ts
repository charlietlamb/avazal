const MAX_TITLE = 200;
const OG_TITLE =
  /<meta[^>]+(?:property|name)=["'](?:og:title|twitter:title)["'][^>]*>/i;
const CONTENT = /content=["']([^"']*)["']/i;
const TITLE = /<title[^>]*>([\s\S]*?)<\/title>/i;
const WHITESPACE = /\s+/g;
const ENTITY = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|#39);/gi;

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

const decode = (text: string) =>
  text.replace(ENTITY, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    }
    if (lower.startsWith("#")) {
      return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
    }
    return NAMED[lower] ?? whole;
  });

const clean = (raw: string | undefined) => {
  const text = decode(raw ?? "")
    .replace(WHITESPACE, " ")
    .trim();
  if (text === "") {
    return null;
  }
  return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1)}…` : text;
};

export const pageTitle = (html: string): string | null => {
  const og = OG_TITLE.exec(html)?.[0];
  return (
    clean(og === undefined ? undefined : CONTENT.exec(og)?.[1]) ??
    clean(TITLE.exec(html)?.[1])
  );
};

export const isHtml = (contentType: string | null) => {
  const type = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "text/html" || type === "application/xhtml+xml";
};
