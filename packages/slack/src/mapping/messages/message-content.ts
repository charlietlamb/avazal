import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Option, Schema } from "effect";
import type { SlackMessage } from "../../schemas/messages/message";
import { SlackRichTextBlock } from "../../schemas/messages/rich-text";
import { mrkdwnToRichText } from "../mrkdwn/mrkdwn";
import { fromRichTextBlocks } from "../rich-text/rich-text";
import { legacyAttachments } from "./attachments";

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
