import { Schema } from "effect";
import { ExternalId } from "../../chat/ids";
import { SlackFailure } from "./slack-failure";
import { ConversationTarget, WorkspaceTarget } from "./slack-target";

export const ChannelAutomation = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
});
export type ChannelAutomation = typeof ChannelAutomation.Type;

export const ChannelPrefs = Schema.Struct({
  whoCanPost: Schema.Array(Schema.String),
  canThread: Schema.Array(Schema.String),
  canHuddle: Schema.Boolean,
  canUploadFiles: Schema.Boolean,
  atChannel: Schema.Boolean,
});
export type ChannelPrefs = typeof ChannelPrefs.Type;

/* Slack tags these bot members "Agent"; the OAuth user profile doesn't say which they are. */
export class ReadAgentMembers extends Schema.TaggedRequest<ReadAgentMembers>()(
  "ReadAgentMembers",
  {
    failure: SlackFailure,
    success: Schema.Array(ExternalId),
    payload: WorkspaceTarget,
  }
) {}

export class ReadChannelAutomations extends Schema.TaggedRequest<ReadChannelAutomations>()(
  "ReadChannelAutomations",
  {
    failure: SlackFailure,
    success: Schema.Array(ChannelAutomation),
    payload: ConversationTarget,
  }
) {}

export class ReadChannelPrefs extends Schema.TaggedRequest<ReadChannelPrefs>()(
  "ReadChannelPrefs",
  { failure: SlackFailure, success: ChannelPrefs, payload: ConversationTarget }
) {}

export class ConvertToPrivate extends Schema.TaggedRequest<ConvertToPrivate>()(
  "ConvertToPrivate",
  { failure: SlackFailure, success: Schema.Void, payload: ConversationTarget }
) {}
