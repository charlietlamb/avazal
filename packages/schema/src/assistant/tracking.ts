import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import { MessageRef } from "../ambient/classification";
import { ConversationId } from "../chat/ids";
import { describedId } from "../ids/prefixed-id";
import { MemberId } from "../principal";
import { ObjectRef, type RefOf } from "../refs/object-ref";

export const TrackStage = Schema.Literal(
  "open",
  "claimed",
  "shipped",
  "told",
  "done"
);
export type TrackStage = typeof TrackStage.Type;

export const TrackingView = Schema.Struct({
  ref: MessageRef,
  stage: TrackStage,
  owner: Schema.optional(
    describedId(MemberId, "The Slack member who claimed the ask.")
  ),
  ownerName: Schema.optional(Schema.String),
  mine: Schema.optional(Schema.Boolean),
  working: Schema.Boolean,
  runId: Schema.optional(AgentRunId),
  pullRequest: Schema.optional(
    Schema.Struct({
      url: Schema.String,
      number: Schema.Int,
      repo: Schema.String,
      merged: Schema.Boolean,
    })
  ),
  issue: Schema.optional(Schema.Struct({ identifier: Schema.String })),
  draft: Schema.optional(
    Schema.Struct({
      draftId: Schema.String.annotations({
        description: "The drafted reply tracking_send posts.",
      }),
      sentAt: Schema.optional(Schema.DateTimeUtc),
    })
  ),
}).annotations({
  identifier: "TrackingView",
  description: "Where a tracked message is: its stage, owner and linked work.",
});
export type TrackingView = typeof TrackingView.Type;

export const TrackingQuery = Schema.Struct({
  conversationId: Schema.optional(ConversationId),
});
export type TrackingQuery = typeof TrackingQuery.Type;

export const PULL_REQUEST_URL =
  /^https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/;

const isLinearIssue = (ref: ObjectRef): ref is RefOf<"LinearIssue"> =>
  ref._tag === "LinearIssue";

export const TrackingLinkTarget = Schema.Union(
  Schema.TaggedStruct("Issue", {
    objectRef: ObjectRef.pipe(
      Schema.filter(isLinearIssue, {
        message: () => "Only a Linear issue can be linked.",
      })
    ),
  }),
  Schema.TaggedStruct("PullRequest", {
    url: Schema.String.pipe(
      Schema.maxLength(2048),
      Schema.pattern(PULL_REQUEST_URL)
    ),
  })
);
export type TrackingLinkTarget = typeof TrackingLinkTarget.Type;

export class TrackingNotFound extends Schema.TaggedError<TrackingNotFound>()(
  "TrackingNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}
