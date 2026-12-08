import { shortcodeText } from "@avazal/search/text/emoji";
import {
  type Inline,
  inlineText,
  type MemberNameOf,
  type RichText,
} from "./rich-text";

const URL_TEXT = /([a-z][a-z0-9+.-]*:\/\/[^\s]+)/gi;

const displayShortcodes = (text: string) =>
  text
    .split(URL_TEXT)
    .map((part, index) => (index % 2 === 0 ? shortcodeText(part) : part))
    .join("");

const displayInline = (inline: Inline, nameOf?: MemberNameOf): string => {
  if (inline._tag === "Emoji") {
    const token = `:${inline.name}:`;
    if (inline.url !== undefined) {
      return token;
    }
    return shortcodeText(
      inline.skinTone === undefined
        ? token
        : `${token}:skin-tone-${inline.skinTone}:`
    );
  }
  return inlineText(inline, nameOf);
};

const displayInlines = (inlines: readonly Inline[], nameOf?: MemberNameOf) => {
  let result = "";
  let text = "";
  for (const inline of inlines) {
    if (inline._tag === "Text" && !inline.style?.code) {
      text += inline.text;
    } else {
      result += displayShortcodes(text) + displayInline(inline, nameOf);
      text = "";
    }
  }
  return result + displayShortcodes(text);
};

export const displayText = (content: RichText, nameOf?: MemberNameOf): string =>
  content.blocks
    .map((block) => {
      if (block._tag === "Code") {
        return block.inlines
          .map((inline) => inlineText(inline, nameOf))
          .join("");
      }
      const text = (inlines: readonly Inline[]) =>
        displayInlines(inlines, nameOf);
      return block._tag === "List"
        ? block.items.map(text).join("\n")
        : text(block.inlines);
    })
    .join("\n");
