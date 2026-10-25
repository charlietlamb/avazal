import type { Attachment } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { Option, Schema } from "effect";
import type { SlackMessage } from "../schemas/message";
import { SlackRichTextBlock } from "../schemas/rich-text";
import { legacyAttachments } from "./attachments";
import { mrkdwnToRichText } from "./mrkdwn";
import { fromRichTextBlocks } from "./rich-text";

export interface MessageContent {
  readonly attachments: readonly Attachment[];
  readonly content: RichText;
}

const isRichText = Schema.is(SlackRichTextBlock);

const mixedContent = (message: SlackMessage): RichText =>
  fromRichTextBlocks(message.blocks.filter(isRichText)).pipe(
    Option.getOrElse(() => mrkdwnToRichText(message.text))
  );

export const messageContent = (message: SlackMessage): MessageContent => {
  const legacy = legacyAttachments(message.attachments);
  return fromRichTextBlocks(message.blocks).pipe(
    Option.match({
      onSome: (content) => ({ content, attachments: legacy }),
      onNone: () => ({
        content: mixedContent(message),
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
