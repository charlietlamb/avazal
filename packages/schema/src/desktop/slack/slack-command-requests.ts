import { Schema } from "effect";
import { ExternalId } from "../../chat/ids";
import { MessageFields } from "../../chat/messages/message";
import { RichText } from "../../chat/messages/rich-text";
import { SlackFailure } from "./slack-failure";
import { ConversationTarget, WorkspaceTarget } from "./slack-target";

const ThreadTarget = {
  ...ConversationTarget,
  threadRootId: Schema.NullOr(ExternalId),
} as const;

export const SlackCommand = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  usage: Schema.String,
  app: Schema.NullOr(Schema.String),
});
export type SlackCommand = typeof SlackCommand.Type;

export const SlackEphemeral = Schema.Struct({
  ...ThreadTarget,
  botId: Schema.NullOr(Schema.String),
  message: MessageFields,
});
export type SlackEphemeral = typeof SlackEphemeral.Type;

export const SlackEphemeralEvent = Schema.Union(
  Schema.TaggedStruct("Shown", SlackEphemeral.fields),
  Schema.TaggedStruct("Removed", {
    ...ConversationTarget,
    messageId: ExternalId,
  })
);
export type SlackEphemeralEvent = typeof SlackEphemeralEvent.Type;

export const SlackAppAction = Schema.Struct({
  actionId: Schema.String,
  blockId: Schema.NullOr(Schema.String),
  label: Schema.String,
  value: Schema.NullOr(Schema.String),
});
export type SlackAppAction = typeof SlackAppAction.Type;

export class RunCommand extends Schema.TaggedRequest<RunCommand>()(
  "RunCommand",
  {
    failure: SlackFailure,
    success: Schema.Struct({ reply: Schema.NullOr(SlackEphemeral) }),
    payload: {
      ...ThreadTarget,
      content: RichText,
    },
  }
) {}

export class ListCommands extends Schema.TaggedRequest<ListCommands>()(
  "ListCommands",
  {
    failure: SlackFailure,
    success: Schema.Array(SlackCommand),
    payload: WorkspaceTarget,
  }
) {}

export class PressAppAction extends Schema.TaggedRequest<PressAppAction>()(
  "PressAppAction",
  {
    failure: SlackFailure,
    success: Schema.Void,
    payload: {
      ...ConversationTarget,
      messageId: ExternalId,
      botId: Schema.String,
      action: SlackAppAction,
    },
  }
) {}
