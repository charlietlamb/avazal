import type { Inline, RichText } from "@avazal/schema/chat-rich-text";
import { blockInlines, plainRichText } from "@avazal/schema/chat-rich-text";
import { shortcodeText } from "@avazal/schema/emoji-text";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { Schema } from "effect";

export const TextObject = Schema.Struct({
  type: Schema.Literal("plain_text", "mrkdwn"),
  text: Schema.String,
});
export type TextObject = typeof TextObject.Type;

export const richText = (object: TextObject): RichText =>
  object.type === "mrkdwn"
    ? mrkdwnToRichText(object.text)
    : plainRichText(shortcodeText(object.text));

export const inlinesOf = (object: TextObject): readonly Inline[] =>
  richText(object).blocks.flatMap(blockInlines);

export const plainOf = (object: TextObject | undefined): string | null =>
  object === undefined ? null : shortcodeText(object.text);
