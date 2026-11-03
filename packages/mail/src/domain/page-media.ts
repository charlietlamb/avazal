import { Option } from "effect";
import { imageUrl } from "./remote-image";

export type ColorScheme = "light" | "dark";

const LINK_TAG = /<link\b[^>]*>/gi;
const META_TAG = /<meta\b[^>]*>/gi;
const IMAGE_META = new Set(["og:image", "og:image:url", "twitter:image"]);
const CLEANSHOT_MEDIA =
  /window\.cleanshotCloudMedia\s*=\s*JSON\.parse\('(.+?)'\)/;
const JS_ESCAPE = /\\(u[0-9a-fA-F]{4}|.)/g;
const WHITESPACE = /\s+/;
const SVG = /\.svg(?:$|[?#])/i;
const GOOGLE_FAVICONS = "https://www.google.com/s2/favicons?sz=64&domain=";

const attribute = (tag: string, name: string): string | null => {
  const match = new RegExp(
    `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i"
  ).exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
};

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

const cleanshotImage = (html: string): string | null => {
  const raw = CLEANSHOT_MEDIA.exec(html)?.[1];
  if (raw === undefined) {
    return null;
  }
  try {
    const media: unknown = JSON.parse(unescapeJs(raw));
    return typeof media === "object" &&
      media !== null &&
      "is_image" in media &&
      media.is_image === true &&
      "media_url" in media &&
      typeof media.media_url === "string"
      ? media.media_url
      : null;
  } catch {
    return null;
  }
};

const metaImage = (html: string) => {
  for (const tag of html.match(META_TAG) ?? []) {
    const key = (
      attribute(tag, "property") ??
      attribute(tag, "name") ??
      ""
    ).toLowerCase();
    const content = attribute(tag, "content");
    if (IMAGE_META.has(key) && content !== null && content !== "") {
      return content;
    }
  }
  return null;
};

export const pageImage = (html: string, page: URL): string | null => {
  const found = cleanshotImage(html) ?? metaImage(html);
  return found === null ? null : absolute(found, page);
};
