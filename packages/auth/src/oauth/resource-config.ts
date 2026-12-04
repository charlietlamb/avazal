import { DOCS_URL } from "@avazal/schema/public/docs";
import { API_ORIGIN, SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { mcpResource } from "@avazal/schema/public/oauth";
import { Config } from "effect";

const isOrigin = (value: string) => {
  const url = URL.parse(value);
  return (
    url !== null &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.origin === value
  );
};

const origin = (key: string, fallback: string) =>
  Config.string(key).pipe(
    Config.withDefault(fallback),
    Config.validate({
      message: "Expected an HTTP origin",
      validation: isOrigin,
    })
  );

export const publicOrigins = Config.all({
  api: origin("API_ORIGIN", API_ORIGIN),
  site: origin("SITE_ORIGIN", SITE_ORIGIN),
  docs: origin("DOCS_ORIGIN", DOCS_URL),
  aliases: Config.array(Config.string(), "MCP_RESOURCE_ALIASES").pipe(
    Config.withDefault([]),
    Config.validate({
      message: "Expected comma-separated HTTP origins",
      validation: (values) => values.every(isOrigin),
    })
  ),
  allowLegacyTokens: Config.boolean("MCP_ALLOW_LEGACY_TOKENS").pipe(
    Config.withDefault(false)
  ),
});

export type PublicOrigins = Config.Config.Success<typeof publicOrigins>;

export const resourceOriginsOf = (origins: PublicOrigins, web: string) => [
  origins.api,
  ...origins.aliases,
  ...(web.startsWith("http:") ? [new URL(web).origin] : []),
];

export const audiencesOf = (origins: PublicOrigins, web: string) =>
  [...new Set(resourceOriginsOf(origins, web))].map(mcpResource);
