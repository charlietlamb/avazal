import type { Inline, RichText } from "@avazal/schema/chat-rich-text";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { Schema } from "effect";
import { shortcodeText } from "@/chat/emoji";

export const TextObject = Schema.Struct({
  type: Schema.Literal("plain_text", "mrkdwn"),
  text: Schema.String,
});
export type TextObject = typeof TextObject.Type;

export const plainRich = (text: string): RichText =>
  text === ""
    ? { blocks: [] }
    : { blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }] };

export const richText = (object: TextObject): RichText =>
  object.type === "mrkdwn"
    ? mrkdwnToRichText(object.text)
    : plainRich(shortcodeText(object.text));

export const inlinesOf = (object: TextObject): readonly Inline[] =>
  richText(object).blocks.flatMap((block) =>
    block._tag === "List" ? block.items.flat() : block.inlines
  );

export const plainOf = (object: TextObject | undefined): string | null =>
  object === undefined ? null : shortcodeText(object.text);
