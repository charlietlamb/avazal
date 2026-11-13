import { Schema } from "effect";
import { ExternalId } from "../../chat/ids";
import { RichText } from "../../chat/messages/rich-text";
import { LaterState } from "../../chat/messages/saved";
import { SlackFailure } from "./slack-failure";
import { ConversationTarget } from "./slack-target";

export class SetMuted extends Schema.TaggedRequest<SetMuted>()("SetMuted", {
  failure: SlackFailure,
  success: Schema.Void,
  payload: { ...ConversationTarget, muted: Schema.Boolean },
}) {}

export class SetFollowing extends Schema.TaggedRequest<SetFollowing>()(
  "SetFollowing",
  {
    failure: SlackFailure,
    success: Schema.Void,
    payload: {
      ...ConversationTarget,
      rootId: ExternalId,
      following: Schema.Boolean,
    },
  }
) {}

export class MarkThreadRead extends Schema.TaggedRequest<MarkThreadRead>()(
  "MarkThreadRead",
  {
    failure: SlackFailure,
    success: Schema.Void,
    payload: {
      ...ConversationTarget,
      rootId: ExternalId,
      messageId: ExternalId,
    },
  }
) {}

export const SlackSavedChange = Schema.Union(
  Schema.TaggedStruct("Add", {}),
  Schema.TaggedStruct("Remove", {}),
  Schema.TaggedStruct("Move", { state: LaterState }),
  Schema.TaggedStruct("Remind", { at: Schema.NullOr(Schema.Date) })
);
export type SlackSavedChange = typeof SlackSavedChange.Type;

export class SetSaved extends Schema.TaggedRequest<SetSaved>()("SetSaved", {
  failure: SlackFailure,
  success: Schema.Void,
  payload: {
    ...ConversationTarget,
    messageId: ExternalId,
    change: SlackSavedChange,
  },
}) {}

/* Null content deletes the Slack draft for the conversation or thread. */
export class SetDraft extends Schema.TaggedRequest<SetDraft>()("SetDraft", {
  failure: SlackFailure,
  success: Schema.Void,
  payload: {
    ...ConversationTarget,
    threadRootId: Schema.NullOr(ExternalId),
    content: Schema.NullOr(RichText),
  },
}) {}
