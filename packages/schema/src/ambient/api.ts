import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { Classification } from "./classification";
import { TriggerId } from "./triggers/trigger-id";

export const AMBIENT_LABELS_PATH = "/v1/ambient/labels";

export const LabelMatch = Schema.Struct({
  id: TriggerId,
  name: Schema.String,
});
export type LabelMatch = typeof LabelMatch.Type;

export const ShadowLabel = Schema.Struct({
  ...Classification.fields,
  threadId: Schema.NullOr(Schema.String),
  at: Schema.Date,
  matches: Schema.Array(LabelMatch),
});
export type ShadowLabel = typeof ShadowLabel.Type;

export class AmbientApi extends HttpApiGroup.make("ambient")
  .add(
    HttpApiEndpoint.get("labels", AMBIENT_LABELS_PATH)
      .addSuccess(Schema.Array(ShadowLabel))
      .addError(HttpApiError.Forbidden)
  )
  .middleware(Authentication) {}
