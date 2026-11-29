import type {
  Inline,
  RichTextText,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import { Option, Schema } from "effect";
import {
  SlackRichTextInline,
  type SlackTextStyle,
  SlackUnknownInline,
} from "../../schemas/messages/rich-text";
import { epochSecondsToDate, isValidDate } from "../ts";

export type CodeInline = Extract<Inline, { readonly _tag: "Text" | "Link" }>;

const decodeInline = Schema.decodeUnknownOption(SlackRichTextInline);
const decodeUnknownInline = Schema.decodeUnknownOption(SlackUnknownInline);

const MAX_LIST_INDENT = 8;

const wholeNumber = (value: number, max: number) => {
  const whole = Math.trunc(value);
  return Number.isFinite(whole) ? Math.min(max, Math.max(0, whole)) : 0;
};

export const listIndent = (value: number) =>
  wholeNumber(value, MAX_LIST_INDENT);

export const listOffset = (value: number) =>
  wholeNumber(value, Number.MAX_SAFE_INTEGER);

const STYLE_KEYS = ["bold", "italic", "strike", "underline", "code"] as const;
const SKIN_TONE = /^(.+)::skin-tone-([2-6])$/;

export const domainStyle = (
  style: SlackTextStyle | undefined
): TextStyle | undefined => {
  const keys = STYLE_KEYS.filter((key) => style?.[key] === true);
  return keys.length === 0
    ? undefined
    : Object.fromEntries(keys.map((key) => [key, true]));
};

export const text = (value: string, style?: TextStyle): RichTextText =>
  style === undefined
    ? { _tag: "Text", text: value }
    : { _tag: "Text", text: value, style };

const isSkinTone = (tone: number | undefined): tone is number =>
  tone !== undefined && Number.isInteger(tone) && tone >= 2 && tone <= 6;

export const emoji = (name: string, tone?: number, url?: string): Inline => {
  const match = SKIN_TONE.exec(name);
  const skinTone = match === null ? tone : Number(match[2]);
  return {
    _tag: "Emoji",
    name: match?.[1] ?? name,
    ...(isSkinTone(skinTone) ? { skinTone } : {}),
    ...(url === undefined ? {} : { url }),
  };
};

const knownInline = (inline: SlackRichTextInline): Inline => {
  switch (inline.type) {
    case "text":
      return text(inline.text, domainStyle(inline.style));
    case "link": {
      const style = domainStyle(inline.style);
      return {
        _tag: "Link",
        url: inline.url,
        ...(inline.text === undefined ? {} : { text: inline.text }),
        ...(style === undefined ? {} : { style }),
      };
    }
    case "canvas":
      return { _tag: "Canvas", fileId: inline.file_id };
    case "user":
      return { _tag: "MemberMention", memberId: inline.user_id };
    case "usergroup":
      return { _tag: "GroupMention", groupId: inline.usergroup_id };
    case "channel":
      return {
        _tag: "ConversationMention",
        conversationExternalId: inline.channel_id,
      };
    case "broadcast":
      return { _tag: "Broadcast", range: inline.range };
    case "emoji":
      return emoji(inline.name, inline.skin_tone, inline.display_url);
    case "date": {
      const at = epochSecondsToDate(inline.timestamp);
      if (!isValidDate(at)) {
        return text(inline.fallback ?? "");
      }
      return {
        _tag: "Date",
        at,
        format: inline.format,
        fallback: inline.fallback ?? at.toISOString(),
      };
    }
    case "color":
      return { _tag: "Color", value: inline.value };
    default:
      return inline satisfies never;
  }
};

const unknownLink = (url: string, label: string | undefined): Inline =>
  label === undefined || label === url
    ? { _tag: "Link", url }
    : { _tag: "Link", url, text: label };

const labelled = (inline: SlackUnknownInline): Option.Option<Inline> =>
  inline.url === undefined
    ? Option.map(Option.fromNullable(inline.text ?? inline.fallback), (value) =>
        text(value)
      )
    : Option.some(unknownLink(inline.url, inline.text));

const unknownInline = (raw: unknown): Inline | null =>
  decodeUnknownInline(raw).pipe(Option.flatMap(labelled), Option.getOrNull);

const inline = (raw: unknown): Inline | null =>
  decodeInline(raw).pipe(
    Option.match({ onNone: () => unknownInline(raw), onSome: knownInline })
  );

export const inlines = (raw: readonly unknown[]): readonly Inline[] =>
  raw.flatMap((element) => inline(element) ?? []);

export const codeInline = (value: Inline): CodeInline | null => {
  switch (value._tag) {
    case "Text":
    case "Link":
      return value;
    case "Emoji":
      return text(`:${value.name}:`);
    case "Date":
      return text(value.fallback);
    case "Broadcast":
      return text(`@${value.range}`);
    case "Color":
      return text(value.value);
    default:
      return null;
  }
};
