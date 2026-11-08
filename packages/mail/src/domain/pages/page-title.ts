import { decodeEntities } from "@avazal/schema/mail/content/html-entities";
import { metaContent } from "./html-attributes";

const MAX_TITLE = 200;
const TITLE_META = new Set(["og:title", "twitter:title"]);
const TITLE = /<title[^>]*>([\s\S]*?)<\/title>/i;
const WHITESPACE = /\s+/g;
const clean = (raw: string | undefined) => {
  const text = decodeEntities(raw ?? "")
    .replace(WHITESPACE, " ")
    .trim();
  if (text === "") {
    return null;
  }
  return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1)}…` : text;
};

export const pageTitle = (html: string): string | null =>
  clean(metaContent(html, TITLE_META) ?? undefined) ??
  clean(TITLE.exec(html)?.[1]);

export const isHtml = (contentType: string | null) => {
  const type = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "text/html" || type === "application/xhtml+xml";
};
