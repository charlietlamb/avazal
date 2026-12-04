import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context, Option, Schema } from "effect";
import { RequiredRisk, ResourceKind } from "../src/operation-annotations";

export class ToyScope extends Context.Tag("ToyScope")<ToyScope, string>() {}

class Pings extends HttpApiGroup.make("pings").add(
  HttpApiEndpoint.post("list", "/v1/pings.list")
    .setPayload(Schema.Struct({ limit: Schema.optional(Schema.Number) }))
    .addSuccess(Schema.Struct({ items: Schema.Array(Schema.String) }))
    .annotate(ToyScope, "pings:read")
    .annotate(RequiredRisk, "read")
    .annotate(ResourceKind, "pings")
    .annotate(OpenApi.Summary, "List pings")
) {}

export class ToyApi extends HttpApi.make("toy").add(Pings) {}

export const toyScope = (annotations: Context.Context<never>) =>
  Option.getOrNull(Context.getOption(annotations, ToyScope));
