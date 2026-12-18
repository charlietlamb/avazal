import { Config, Option } from "effect";
import { DOCS_URL } from "./docs";
import { API_ORIGIN, SITE_ORIGIN, WORK_API_ORIGIN } from "./endpoints";

const isOrigin = (value: string) =>
  URL.canParse(value) && new URL(value).origin === value;

const origin = (name: string, fallback: string) =>
  Config.string(name).pipe(
    Config.withDefault(fallback),
    Config.validate({
      message: `${name} must be a bare origin such as ${fallback}`,
      validation: isOrigin,
    })
  );

const origins = (name: string) =>
  Config.array(Config.string(), name).pipe(
    Config.map((values) =>
      values.map((value) => value.trim()).filter((value) => value.length > 0)
    ),
    Config.validate({
      message: `${name} must list bare origins separated by commas`,
      validation: (values) => values.every(isOrigin),
    })
  );

export const PublicOriginsConfig = Config.all({
  api: origin("API_ORIGIN", API_ORIGIN),
  apiAliases: Config.option(origins("API_ORIGIN_ALIASES")),
  site: origin("SITE_ORIGIN", SITE_ORIGIN),
  docs: origin("DOCS_ORIGIN", DOCS_URL),
}).pipe(
  Config.map(({ api, apiAliases, ...rest }) => ({
    ...rest,
    api,
    apiAliases: Option.getOrElse(apiAliases, () =>
      api === API_ORIGIN ? [WORK_API_ORIGIN] : []
    ),
  }))
);

export type PublicOrigins = Config.Config.Success<typeof PublicOriginsConfig>;

export const apiOriginsOf = (config: PublicOrigins) => [
  ...new Set([config.api, ...config.apiAliases]),
];
