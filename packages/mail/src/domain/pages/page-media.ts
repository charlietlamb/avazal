import type { ColorScheme } from "@avazal/schema/mail/api/link-titles";
import { Option, Schema } from "effect";
import { attribute, metaContent } from "./html-attributes";
import { imageUrl } from "./remote-image";

const LINK_TAG = /<link\b[^>]*>/gi;
const IMAGE_META = new Set(["og:image", "og:image:url", "twitter:image"]);
const CLEANSHOT_MEDIA =
  /window\.cleanshotCloudMedia\s*=\s*JSON\.parse\('(.+?)'\)/;
const JS_ESCAPE = /\\(u[0-9a-fA-F]{4}|.)/g;
const WHITESPACE = /\s+/;
const SVG = /\.svg(?:$|[?#])/i;
const GOOGLE_FAVICONS = "https://www.google.com/s2/favicons?sz=64&domain=";

const absolute = (href: string, base: URL) =>
  imageUrl(href.replaceAll("&amp;", "&"), base).pipe(
    Option.map((url) => url.href),
    Option.getOrNull
  );

const relTokens = (tag: string) =>
  (attribute(tag, "rel") ?? "").toLowerCase().split(WHITESPACE);

const iconRank = (tag: string, scheme: ColorScheme) => {
  const media = (attribute(tag, "media") ?? "").toLowerCase();
  const other = scheme === "dark" ? "light" : "dark";
  const schemeRank = media.includes(other)
    ? 2
    : Number(!media.includes(scheme));
  const touchRank = relTokens(tag).includes("apple-touch-icon") ? 1 : 0;
  return schemeRank * 2 + touchRank;
};

const isIconTag = (tag: string) => {
  const rel = relTokens(tag);
  const type = (attribute(tag, "type") ?? "").toLowerCase();
  const href = attribute(tag, "href") ?? "";
  return (
    (rel.includes("icon") || rel.includes("apple-touch-icon")) &&
    href !== "" &&
    type !== "image/svg+xml" &&
    !SVG.test(href)
  );
};

export const pageIcons = (
  html: string,
  page: URL,
  scheme: ColorScheme
): readonly string[] => {
  const ranked = (html.match(LINK_TAG) ?? [])
    .filter(isIconTag)
    .map((tag, order) => ({ tag, order, rank: iconRank(tag, scheme) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .flatMap(({ tag }) => absolute(attribute(tag, "href") ?? "", page) ?? []);
  return [
    ...new Set([
      ...ranked,
      new URL("/favicon.ico", page).href,
      `${GOOGLE_FAVICONS}${encodeURIComponent(page.hostname)}`,
    ]),
  ];
};

const unescapeJs = (text: string) =>
  text.replace(JS_ESCAPE, (_, escaped: string) =>
    escaped.length === 5
      ? String.fromCharCode(Number.parseInt(escaped.slice(1), 16))
      : escaped
  );

const CleanshotMedia = Schema.parseJson(
  Schema.Struct({ is_image: Schema.Literal(true), media_url: Schema.String })
);
const decodeCleanshotMedia = Schema.decodeUnknownOption(CleanshotMedia);

const cleanshotImage = (html: string): string | null =>
  Option.fromNullable(CLEANSHOT_MEDIA.exec(html)?.[1]).pipe(
    Option.flatMap((raw) => decodeCleanshotMedia(unescapeJs(raw))),
    Option.map((media) => media.media_url),
    Option.getOrNull
  );

export const pageImage = (html: string, page: URL): string | null => {
  const found = cleanshotImage(html) ?? metaContent(html, IMAGE_META);
  return found === null ? null : absolute(found, page);
};
