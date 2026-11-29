import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { ObjectSummary } from "./object-summary";

export const MAX_RESOLVE_URLS = 100;

export const ResolveRefs = Schema.Struct({
  urls: Schema.Array(Schema.String).pipe(Schema.maxItems(MAX_RESOLVE_URLS)),
});
export type ResolveRefs = typeof ResolveRefs.Type;

export const ResolvedRefs = Schema.Record({
  key: Schema.String,
  value: ObjectSummary,
});
export type ResolvedRefs = typeof ResolvedRefs.Type;

export const MAX_SEARCH_RESULTS = 20;

export const SearchRefs = Schema.Struct({
  q: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(200)),
  limit: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.int(),
      Schema.between(1, MAX_SEARCH_RESULTS)
    )
  ),
});
export type SearchRefs = typeof SearchRefs.Type;

export class RefsApi extends HttpApiGroup.make("refs")
  .add(
    HttpApiEndpoint.post("resolve", "/v1/refs/resolve")
      .setPayload(ResolveRefs)
      .addSuccess(ResolvedRefs)
  )
  .add(
    HttpApiEndpoint.get("search", "/v1/refs/search")
      .setUrlParams(SearchRefs)
      .addSuccess(Schema.Array(ObjectSummary))
  )
  .middleware(Authentication) {}
