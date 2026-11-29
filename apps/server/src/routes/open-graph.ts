import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { GENERIC_SHARE_TITLE } from "@avazal/schema/api/open-graph";
import { escapeHtml } from "@avazal/schema/mail/content/html-escape";
import { isObjectId } from "@avazal/schema/refs/object-id";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

const meta = (key: "name" | "property", name: string, content: string) =>
  `<meta ${key}="${name}" content="${escapeHtml(content)}">`;

export const openGraphPage = (id: string) => {
  const url = isObjectId(id) ? [meta("property", "og:url", objectUrl(id))] : [];
  return [
    "<!doctype html>",
    '<html><head><meta charset="utf-8">',
    `<title>${GENERIC_SHARE_TITLE}</title>`,
    meta("name", "robots", "noindex"),
    meta("property", "og:site_name", "Avazal"),
    meta("property", "og:type", "website"),
    meta("property", "og:title", GENERIC_SHARE_TITLE),
    ...url,
    meta("name", "twitter:card", "summary"),
    meta("name", "twitter:title", GENERIC_SHARE_TITLE),
    "</head><body></body></html>",
  ].join("");
};

export const OpenGraphApiLive = HttpApiBuilder.group(
  AvazalApi,
  "openGraph",
  (handlers) =>
    handlers.handle("object", ({ path }) =>
      Effect.succeed(openGraphPage(path.id)).pipe(
        Effect.withSpan("OpenGraphApi.object")
      )
    )
);
