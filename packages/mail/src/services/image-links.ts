import { createHmac, timingSafeEqual } from "node:crypto";
import { AuthConfig } from "@avazal/auth/config";
import {
  IMAGE_PROXY_PATH,
  IMAGE_URL_ATTRIBUTES,
  mapSrcsetUrls,
} from "@avazal/schema/email-images";
import { Context, Effect, Layer, Option, Redacted } from "effect";

const SIGNATURE_LENGTH = 22;
const SINGLE_URL_ATTRIBUTES = IMAGE_URL_ATTRIBUTES.filter(
  (name) => name !== "srcset"
);
const ATTRIBUTE = new RegExp(
  String.raw`(\s(?:${SINGLE_URL_ATTRIBUTES.join("|")})\s*=\s*)(["']?)\s*((?:https?:)?\/\/[^"'\s>]+)\2`,
  "gi"
);
const SRCSET = /(\ssrcset\s*=\s*)(?:(["'])([^"']*)\2|([^\s"'>]+))/gi;
const REMOTE = /^(?:https?:)?\/\//i;
const CSS_URL =
  /url\(\s*(?:&quot;|&#39;|['"])?\s*((?:https?:)?\/\/[^)'"\s]+?)\s*(?:&quot;|&#39;|['"])?\s*\)/gi;
const ENTITY = /&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi;
const NAMED: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
};
const TRACKERS = [
  /\/wf\/open\b/i,
  /\/track\/open\b/i,
  /\/open\.(?:gif|php)\b/i,
];

const decodeEntities = (value: string) =>
  value.replace(ENTITY, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    }
    if (lower.startsWith("#")) {
      return String.fromCodePoint(Number(lower.slice(1)));
    }
    return NAMED[lower] ?? whole;
  });

const absolute = (url: string) => (url.startsWith("//") ? `https:${url}` : url);

const isTracker = (url: string) =>
  TRACKERS.some((pattern) => pattern.test(url));

export interface ImageLinksShape {
  readonly rewrite: (html: string) => string;
  readonly target: (
    signature: string,
    encoded: string
  ) => Option.Option<string>;
}

export class ImageLinks extends Context.Tag("@avazal/mail/ImageLinks")<
  ImageLinks,
  ImageLinksShape
>() {}

export const makeImageLinks = (secret: string): ImageLinksShape => {
  const key = createHmac("sha256", secret)
    .update("avazal:image-links")
    .digest();
  const sign = (url: string) =>
    createHmac("sha256", key)
      .update(url)
      .digest("base64url")
      .slice(0, SIGNATURE_LENGTH);

  const link = (raw: string) => {
    const url = absolute(decodeEntities(raw.trim()));
    return isTracker(url)
      ? undefined
      : `${IMAGE_PROXY_PATH}/${sign(url)}?u=${Buffer.from(url).toString("base64url")}`;
  };

  const proxiedOrSame = (url: string) =>
    REMOTE.test(url) ? (link(url) ?? url) : url;

  const rewrite = (html: string) =>
    html
      .replace(ATTRIBUTE, (whole, name: string, quote: string, url: string) => {
        const proxied = link(url);
        return proxied === undefined
          ? whole
          : `${name}${quote}${proxied}${quote}`;
      })
      .replace(
        SRCSET,
        (
          _,
          name: string,
          quote: string | undefined,
          quoted: string | undefined,
          bare: string | undefined
        ) =>
          `${name}${quote ?? ""}${mapSrcsetUrls(quoted ?? bare ?? "", proxiedOrSame)}${quote ?? ""}`
      )
      .replace(CSS_URL, (whole, url: string) => {
        const proxied = link(url);
        return proxied === undefined ? whole : `url(${proxied})`;
      });

  const target = (signature: string, encoded: string) => {
    const url = Buffer.from(encoded, "base64url").toString();
    const expected = Buffer.from(sign(url));
    const given = Buffer.from(signature);
    return given.length === expected.length && timingSafeEqual(given, expected)
      ? Option.some(url)
      : Option.none();
  };

  return ImageLinks.of({ rewrite, target });
};

export const ImageLinksLive = Layer.effect(
  ImageLinks,
  Effect.map(AuthConfig, (config) =>
    makeImageLinks(Redacted.value(config.secret))
  )
);
