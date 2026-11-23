import { ExternalId } from "@avazal/schema/chat/ids";
import {
  BroadcastRange,
  type Inline,
  SkinTone,
} from "@avazal/schema/chat/messages/rich-text";
import {
  inlineRefChildren,
  inlineRefClass,
} from "@avazal/ui/lib/text/inline-ref";
import { Option, Schema } from "effect";
import { type EmojiGlyph, withSkinTone } from "@/chat/emoji/emoji";

export type ComposerToken = Extract<
  Inline,
  {
    readonly _tag:
      | "MemberMention"
      | "ConversationMention"
      | "GroupMention"
      | "Broadcast"
      | "Emoji"
      | "Link"
      | "Canvas";
  }
>;

export interface TokenLabels {
  readonly channel: (externalId: string) => string;
  readonly emoji: (name: string) => EmojiGlyph;
  readonly group: (groupId: string) => string;
  readonly member: (memberId: string) => string;
  readonly mine: (token: ComposerToken) => boolean;
}

export const TOKEN_ATTRIBUTE = "data-token";
const VALUE_ATTRIBUTE = "data-value";
const SKIN_ATTRIBUTE = "data-skin";
const TEXT_ATTRIBUTE = "data-text";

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
    case "Link":
      return token.url;
    case "Canvas":
      return token.fileId;
    default:
      return token.name;
  }
};

const tokenLabel = (token: ComposerToken, labels: TokenLabels) => {
  switch (token._tag) {
    case "MemberMention":
      return `@${labels.member(token.memberId)}`;
    case "ConversationMention":
      return labels.channel(token.conversationExternalId);
    case "GroupMention":
      return `@${labels.group(token.groupId)}`;
    case "Broadcast":
      return `@${token.range}`;
    case "Link":
      return token.text ?? token.url;
    case "Canvas":
      return "Canvas";
    default:
      return (
        withSkinTone(labels.emoji(token.name), token.skinTone).text ??
        `:${token.name}:`
      );
  }
};

const tokenIcon = (token: ComposerToken) =>
  token._tag === "ConversationMention" ? "#" : null;

const tokenClass = (token: ComposerToken, labels: TokenLabels) =>
  token._tag === "ConversationMention" ||
  token._tag === "Link" ||
  token._tag === "Canvas"
    ? inlineRefClass()
    : inlineRefClass(labels.mine(token) ? "attention" : "mention");

const labelToken = (
  element: Element,
  token: ComposerToken,
  labels: TokenLabels
) => {
  const icon = tokenIcon(token);
  const label = tokenLabel(token, labels);
  if (element.textContent !== `${icon ?? ""}${label}`) {
    element.replaceChildren(
      ...inlineRefChildren(element.ownerDocument, icon, label)
    );
  }
  element.className = tokenClass(token, labels);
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
  if (token._tag === "Link" && token.text !== undefined) {
    element.setAttribute(TEXT_ATTRIBUTE, token.text);
  }
  if (token._tag !== "Emoji") {
    labelToken(element, token, labels);
    return element;
  }
  const glyph = labels.emoji(token.name);
  if (glyph.url) {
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

export const tokenIncludes = (
  token: ComposerToken,
  me: string | null,
  group: (
    groupId: string
  ) => { readonly memberIds: readonly string[] } | undefined
) => {
  switch (token._tag) {
    case "MemberMention":
      return token.memberId === me;
    case "GroupMention":
      return (
        me !== null && (group(token.groupId)?.memberIds.includes(me) ?? false)
      );
    case "Broadcast":
      return true;
    default:
      return false;
  }
};

export const relabelTokens = (root: Element, labels: TokenLabels) => {
  for (const element of root.querySelectorAll(`[${TOKEN_ATTRIBUTE}]`)) {
    const token = readToken(element);
    if (token === null) {
      continue;
    }
    if (token._tag === "Emoji") {
      const updated = tokenElement(root.ownerDocument, token, labels);
      if (element.innerHTML !== updated.innerHTML) {
        element.replaceChildren(...updated.childNodes);
      }
      continue;
    }
    labelToken(element, token, labels);
  }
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
    case "Canvas":
      return withId(value, (fileId) => ({ _tag: tag, fileId }));
    case "Broadcast":
      return Option.getOrNull(
        Option.map(decodeRange(value), (range) => ({ _tag: tag, range }))
      );
    case "Link": {
      const text = element.getAttribute(TEXT_ATTRIBUTE);
      return value === ""
        ? null
        : { _tag: tag, url: value, ...(text === null ? {} : { text }) };
    }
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
