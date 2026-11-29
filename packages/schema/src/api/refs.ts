import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ObjectSummary } from "../refs/object-summary";
import { ResolvedRefs, ResolveRefs, SearchRefs } from "../refs/refs-api";
import { Authentication } from "./authentication";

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
