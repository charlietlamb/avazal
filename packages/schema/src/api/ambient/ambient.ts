import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  AMBIENT_LABELS_PATH,
  AMBIENT_STATE_PATH,
  AmbientStateRequest,
  MessageAmbient,
  ShadowLabel,
} from "../../ambient/api";
import { EffectNotUndoable, ReceiptId } from "../../ambient/effects";
import { LinkId, LinkNotFound } from "../../ambient/links";
import { Authentication } from "../authentication";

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
