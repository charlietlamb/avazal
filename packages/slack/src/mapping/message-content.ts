import type { Attachment } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { Option } from "effect";
import type { SlackMessage } from "../schemas/message";
import { legacyAttachments } from "./attachments";
import { mrkdwnToRichText } from "./mrkdwn";
import { fromRichTextBlocks } from "./rich-text";

export interface MessageContent {
  readonly attachments: readonly Attachment[];
  readonly content: RichText;
}

export const messageContent = (message: SlackMessage): MessageContent => {
  const legacy = legacyAttachments(message.attachments);
  return fromRichTextBlocks(message.blocks).pipe(
    Option.match({
      onSome: (content) => ({ content, attachments: legacy }),
      onNone: () => ({
        content: mrkdwnToRichText(message.text),
        attachments:
          message.blocks.length === 0
            ? legacy
            : [
                {
                  _tag: "ProviderBlocks",
                  provider: "slack",
                  payload: message.blocks,
                },
                ...legacy,
              ],
      }),
    })
  );
};
