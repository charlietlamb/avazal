import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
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

export class RefsApi extends HttpApiGroup.make("refs")
  .add(
    HttpApiEndpoint.post("resolve", "/v1/refs/resolve")
      .setPayload(ResolveRefs)
      .addSuccess(ResolvedRefs)
  )
  .middleware(Authentication) {}
