import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { Classification } from "./classification";

export const AMBIENT_LABELS_PATH = "/v1/ambient/labels";

export const LabelView = Schema.Struct({
  ...Classification.fields,
  createdAt: Schema.DateFromString,
});
export type LabelView = typeof LabelView.Type;

export class AmbientApi extends HttpApiGroup.make("ambient")
  .add(
    HttpApiEndpoint.get("labels", AMBIENT_LABELS_PATH).addSuccess(
      Schema.Array(LabelView)
    )
  )
  .middleware(Authentication) {}
