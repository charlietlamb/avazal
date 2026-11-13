import { Schema } from "effect";
import { RichText } from "../../chat/messages/rich-text";
import { SlackFailure } from "./slack-failure";
import { WorkspaceTarget } from "./slack-target";

export const SlackSent = Schema.Struct({
  messageId: Schema.String,
  message: Schema.Unknown,
});

export class SendMessage extends Schema.TaggedRequest<SendMessage>()(
  "SendMessage",
  {
    failure: SlackFailure,
    success: SlackSent,
    payload: {
      ...WorkspaceTarget,
      conversationId: Schema.String,
      content: RichText,
      threadRootId: Schema.NullOr(Schema.String),
      broadcast: Schema.Boolean,
      clientMessageId: Schema.String,
    },
  }
) {}
