import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  PressAppAction,
  RunCommand,
  type SlackEphemeral,
} from "@avazal/schema/desktop/slack/slack-command-requests";
import { Option, Schema } from "effect";
import type { AppAction } from "@/chat/app-content/app-content";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { showEphemeral } from "@/chat/commands/slack-ephemerals";
import { askSlack } from "@/lib/desktop/ask-slack";

/* Runs a slash command through the desktop's Slack session; null where there is none. */
export function useSlackCommand(
  conversation: Conversation,
  threadRootId: ExternalId | null
) {
  const session = useSlackSession();
  if (session === null) {
    return null;
  }
  return (content: RichText) =>
    askSlack(
      session.call,
      new RunCommand({
        workspaceId: session.workspaceId,
        conversationId: conversation.externalId,
        threadRootId,
        content,
      })
    ).then(({ reply }) => {
      if (reply !== null) {
        showEphemeral(reply);
      }
    });
}

const ActionBlocks = Schema.Array(
  Schema.Struct({
    block_id: Schema.optional(Schema.String),
    elements: Schema.optional(
      Schema.Array(
        Schema.Struct({
          action_id: Schema.optional(Schema.String),
          text: Schema.optional(Schema.Struct({ text: Schema.String })),
        })
      )
    ),
  })
);
const decodeBlocks = Schema.decodeUnknownOption(ActionBlocks);

/* Slack wants the pressed button's label back, so it is read from the message's own blocks. */
const labelOf = (ephemeral: SlackEphemeral, action: AppAction) =>
  ephemeral.message.attachments
    .flatMap((attachment) =>
      attachment._tag === "ProviderBlocks"
        ? Option.getOrElse(decodeBlocks(attachment.payload), () => [])
        : []
    )
    .filter((block) => (block.block_id ?? null) === action.blockId)
    .flatMap((block) => block.elements ?? [])
    .find((element) => element.action_id === action.actionId)?.text?.text ?? "";

export function useEphemeralPress(ephemeral: SlackEphemeral) {
  const session = useSlackSession();
  const botId = ephemeral.botId;
  if (session === null || botId === null) {
    return null;
  }
  return (action: AppAction) =>
    askSlack(
      session.call,
      new PressAppAction({
        workspaceId: ephemeral.workspaceId,
        conversationId: ephemeral.conversationId,
        messageId: ephemeral.message.id,
        botId,
        action: { ...action, label: labelOf(ephemeral, action) },
      })
    );
}
