import { Schema } from "effect";

export const MAX_TITLE_URLS = 50;
const MAX_URL_LENGTH = 2048;

export const LinkTitlesRequest = Schema.Struct({
  urls: Schema.Array(Schema.String.pipe(Schema.maxLength(MAX_URL_LENGTH))).pipe(
    Schema.maxItems(MAX_TITLE_URLS)
  ),
});
export type LinkTitlesRequest = typeof LinkTitlesRequest.Type;

export const LinkTitles = Schema.Record({
  key: Schema.String,
  value: Schema.NullOr(Schema.String),
});
export type LinkTitles = typeof LinkTitles.Type;

export const LINK_ICON_PATH = "/v1/links/icon";
export const LINK_IMAGE_PATH = "/v1/links/image";

export const ColorScheme = Schema.Literal("light", "dark");
export type ColorScheme = typeof ColorScheme.Type;

const LinkUrl = Schema.String.pipe(Schema.maxLength(MAX_URL_LENGTH));

export const LinkIconParams = Schema.Struct({
  url: LinkUrl,
  scheme: Schema.optionalWith(ColorScheme, {
    default: () => "light",
  }),
});

export const LinkImageParams = Schema.Struct({ url: LinkUrl });
