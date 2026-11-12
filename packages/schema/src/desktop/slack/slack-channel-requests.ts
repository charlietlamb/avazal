import { Schema } from "effect";
import { SlackFailure } from "./slack-failure";
import { ConversationTarget } from "./slack-target";

export const ChannelAppKind = Schema.Literal("agent", "ai", "workflow", "app");
export type ChannelAppKind = typeof ChannelAppKind.Type;

export const ChannelApp = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
  kind: ChannelAppKind,
  iconUrl: Schema.NullOr(Schema.String),
});
export type ChannelApp = typeof ChannelApp.Type;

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

export class ReadChannelApps extends Schema.TaggedRequest<ReadChannelApps>()(
  "ReadChannelApps",
  {
    failure: SlackFailure,
    success: Schema.Array(ChannelApp),
    payload: ConversationTarget,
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
