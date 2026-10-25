import { ExternalId } from "@avazal/schema/chat-ids";
import {
  BroadcastRange,
  type Inline,
  SkinTone,
} from "@avazal/schema/chat-rich-text";
import { Option, Schema } from "effect";
import type { EmojiGlyph } from "@/chat/emoji";

export type ComposerToken = Extract<
  Inline,
  {
    readonly _tag:
      | "MemberMention"
      | "ConversationMention"
      | "GroupMention"
      | "Broadcast"
      | "Emoji";
  }
>;

export interface TokenLabels {
  readonly channel: (externalId: string) => string;
  readonly emoji: (name: string) => EmojiGlyph;
  readonly member: (memberId: string) => string;
}

export const TOKEN_ATTRIBUTE = "data-token";
const VALUE_ATTRIBUTE = "data-value";
const SKIN_ATTRIBUTE = "data-skin";

const decodeRange = Schema.decodeUnknownOption(BroadcastRange);
const decodeSkin = Schema.decodeUnknownOption(SkinTone);
const decodeId = Schema.decodeUnknownOption(ExternalId);

const tokenValue = (token: ComposerToken) => {
  switch (token._tag) {
    case "MemberMention":
      return token.memberId;
    case "ConversationMention":
      return token.conversationExternalId;
    case "GroupMention":
      return token.groupId;
    case "Broadcast":
      return token.range;
    default:
      return token.name;
  }
};

const tokenLabel = (token: ComposerToken, labels: TokenLabels) => {
  switch (token._tag) {
    case "MemberMention":
      return `@${labels.member(token.memberId)}`;
    case "ConversationMention":
      return `#${labels.channel(token.conversationExternalId)}`;
    case "GroupMention":
      return "@group";
    case "Broadcast":
      return `@${token.range}`;
    default:
      return labels.emoji(token.name).text ?? `:${token.name}:`;
  }
};

export const tokenElement = (
  doc: Document,
  token: ComposerToken,
  labels: TokenLabels
): HTMLElement => {
  const element = doc.createElement("span");
  element.setAttribute(TOKEN_ATTRIBUTE, token._tag);
  element.setAttribute(VALUE_ATTRIBUTE, tokenValue(token));
  element.setAttribute("contenteditable", "false");
  if (token._tag === "Emoji" && token.skinTone !== undefined) {
    element.setAttribute(SKIN_ATTRIBUTE, String(token.skinTone));
  }
  const glyph = token._tag === "Emoji" ? labels.emoji(token.name) : null;
  if (glyph?.url) {
    const image = doc.createElement("img");
    image.setAttribute("src", glyph.url);
    image.setAttribute("alt", `:${tokenValue(token)}:`);
    image.setAttribute("width", "16");
    image.setAttribute("height", "16");
    element.append(image);
    return element;
  }
  element.textContent = tokenLabel(token, labels);
  return element;
};

const withId = (
  value: string,
  make: (id: ExternalId) => ComposerToken
): ComposerToken | null => Option.getOrNull(Option.map(decodeId(value), make));

export const readToken = (element: Element): ComposerToken | null => {
  const tag = element.getAttribute(TOKEN_ATTRIBUTE);
  const value = element.getAttribute(VALUE_ATTRIBUTE) ?? "";
  switch (tag) {
    case "MemberMention":
      return withId(value, (memberId) => ({ _tag: tag, memberId }));
    case "ConversationMention":
      return withId(value, (conversationExternalId) => ({
        _tag: tag,
        conversationExternalId,
      }));
    case "GroupMention":
      return withId(value, (groupId) => ({ _tag: tag, groupId }));
    case "Broadcast":
      return Option.getOrNull(
        Option.map(decodeRange(value), (range) => ({ _tag: tag, range }))
      );
    case "Emoji": {
      const skinTone = Option.getOrUndefined(
        decodeSkin(Number(element.getAttribute(SKIN_ATTRIBUTE)))
      );
      return value === ""
        ? null
        : {
            _tag: tag,
            name: value,
            ...(skinTone === undefined ? {} : { skinTone }),
          };
    }
    default:
      return null;
  }
};
