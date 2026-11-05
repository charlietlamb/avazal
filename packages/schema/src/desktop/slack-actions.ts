import { Schema } from "effect";
import { ExternalId } from "../chat/ids";
import { LaterState } from "../chat/messages/saved";

const Target = {
  workspaceId: Schema.String,
  conversationId: ExternalId,
};

export const SlackSetMuted = Schema.TaggedStruct("SetMuted", {
  ...Target,
  muted: Schema.Boolean,
});

export const SlackSetFollowing = Schema.TaggedStruct("SetFollowing", {
  ...Target,
  rootId: ExternalId,
  following: Schema.Boolean,
});

export const SlackSavedChange = Schema.Union(
  Schema.TaggedStruct("Add", {}),
  Schema.TaggedStruct("Remove", {}),
  Schema.TaggedStruct("Move", { state: LaterState }),
  Schema.TaggedStruct("Remind", { at: Schema.NullOr(Schema.Date) })
);
export type SlackSavedChange = typeof SlackSavedChange.Type;

export const SlackSetSaved = Schema.TaggedStruct("SetSaved", {
  ...Target,
  messageId: ExternalId,
  change: SlackSavedChange,
});

export const SlackActionRequest = Schema.Union(
  SlackSetMuted,
  SlackSetFollowing,
  SlackSetSaved
);
export type SlackActionRequest = typeof SlackActionRequest.Type;

export const SlackActionOutcome = Schema.Union(
  Schema.TaggedStruct("Done", {}),
  Schema.TaggedStruct("NotDone", { reason: Schema.String }),
  Schema.TaggedStruct("Unknown", { reason: Schema.String })
);
export type SlackActionOutcome = typeof SlackActionOutcome.Type;
