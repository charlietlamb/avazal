import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ChatMessageRef } from "../ambient/effects";
import { ConversationId } from "../chat/ids";
import { FeatureAccess } from "../workspace-features";
import { OwedNotFound } from "./errors";
import { OwedCursor, OwedGroup, OwedMark, OwedPage } from "./owed";
import { TrackingNotFound, TrackingView } from "./tracking";

export const OwedQuery = Schema.Struct({
  group: Schema.optional(OwedGroup),
  cursor: Schema.optional(Schema.parseJson(OwedCursor)),
});
export type OwedQuery = typeof OwedQuery.Type;

export const TrackingQuery = Schema.Struct({
  conversationId: Schema.optional(ConversationId),
});
export type TrackingQuery = typeof TrackingQuery.Type;

export class AssistantApi extends HttpApiGroup.make("assistant")
  .add(
    HttpApiEndpoint.get("owed", "/v1/assistant/owed")
      .setUrlParams(OwedQuery)
      .addSuccess(OwedPage)
  )
  .add(
    HttpApiEndpoint.patch(
      "markOwed",
      "/v1/assistant/owed/:conversationId/:messageId"
    )
      .setPath(ChatMessageRef)
      .setPayload(OwedMark)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(OwedNotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "claimOwed",
      "/v1/assistant/owed/:conversationId/:messageId/claim"
    )
      .setPath(ChatMessageRef)
      .addSuccess(TrackingView)
      .addError(TrackingNotFound)
  )
  .add(
    HttpApiEndpoint.get("tracking", "/v1/assistant/tracking")
      .setUrlParams(TrackingQuery)
      .addSuccess(Schema.Array(TrackingView))
  )
  .middleware(FeatureAccess("assistant")) {}
