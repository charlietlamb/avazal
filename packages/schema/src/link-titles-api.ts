import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./principal";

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

export class LinkTitlesApi extends HttpApiGroup.make("links")
  .add(
    HttpApiEndpoint.post("titles", "/v1/links/titles")
      .setPayload(LinkTitlesRequest)
      .addSuccess(LinkTitles)
  )
  .middleware(Authentication) {}
