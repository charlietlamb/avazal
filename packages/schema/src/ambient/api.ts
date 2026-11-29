import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { Authentication } from "../authentication";
import { ObjectSummary } from "../refs/object-summary";
import { Classification, MessageRef } from "./classification";
import { EffectNotUndoable, EffectReceipt, ReceiptId } from "./effects";
import { LinkBasis, LinkId, LinkKind, LinkNotFound } from "./links";
import { TriggerId } from "./triggers/trigger-id";
import { Verdict } from "./verdict";

export const AMBIENT_LABELS_PATH = "/v1/ambient/labels";
export const AMBIENT_STATE_PATH = "/v1/ambient/state";
export const AMBIENT_STATE_LIMIT = 100;

export const LabelMatch = Schema.Struct({
  id: TriggerId,
  name: Schema.String,
});
export type LabelMatch = typeof LabelMatch.Type;

export const RelatedLink = Schema.Struct({
  id: LinkId,
  kind: LinkKind,
  basis: LinkBasis,
  confidence: Schema.optional(Probability),
  target: ObjectSummary,
});
export type RelatedLink = typeof RelatedLink.Type;

export const ShadowLabel = Schema.Struct({
  ...Classification.fields,
  threadId: Schema.NullOr(Schema.String),
  at: Schema.Date,
  matches: Schema.Array(LabelMatch),
  verdict: Schema.NullOr(Verdict),
  links: Schema.Array(RelatedLink),
});
export type ShadowLabel = typeof ShadowLabel.Type;
export type ShadowRow = Omit<ShadowLabel, "verdict" | "links">;

export const MessageAmbient = Schema.Struct({
  message: MessageRef,
  verdict: Schema.NullOr(Verdict),
  links: Schema.Array(RelatedLink),
  effects: Schema.Array(EffectReceipt),
});
export type MessageAmbient = typeof MessageAmbient.Type;

export const AmbientStateRequest = Schema.Struct({
  messages: Schema.Array(MessageRef).pipe(Schema.maxItems(AMBIENT_STATE_LIMIT)),
});
export type AmbientStateRequest = typeof AmbientStateRequest.Type;

export class AmbientApi extends HttpApiGroup.make("ambient")
  .add(
    HttpApiEndpoint.get("labels", AMBIENT_LABELS_PATH)
      .addSuccess(Schema.Array(ShadowLabel))
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("state", AMBIENT_STATE_PATH)
      .setPayload(AmbientStateRequest)
      .addSuccess(Schema.Array(MessageAmbient))
  )
  .add(
    HttpApiEndpoint.post("unlink", "/v1/ambient/links/:linkId/unlink")
      .setPath(Schema.Struct({ linkId: LinkId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(LinkNotFound)
  )
  .add(
    HttpApiEndpoint.post("undo", "/v1/ambient/receipts/:receiptId/undo")
      .setPath(Schema.Struct({ receiptId: ReceiptId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(EffectNotUndoable)
  )
  .middleware(Authentication) {}
