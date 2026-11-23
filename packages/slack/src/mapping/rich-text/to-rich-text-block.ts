import type {
  Inline,
  RichText,
  RichTextBlock,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import type {
  SlackRichTextElement,
  SlackRichTextInline,
} from "../../schemas/messages/rich-text";

export interface SlackRichTextBlockOut {
  readonly elements: readonly SlackRichTextElement[];
  readonly type: "rich_text";
}

const withStyle = (style: TextStyle | undefined) =>
  style === undefined ? {} : { style };

const toInline = (inline: Inline): SlackRichTextInline => {
  switch (inline._tag) {
    case "Text":
      return { type: "text", text: inline.text, ...withStyle(inline.style) };
    case "Link":
      return {
        type: "link",
        url: inline.url,
        ...(inline.text === undefined ? {} : { text: inline.text }),
        ...withStyle(inline.style),
      };
    case "Canvas":
      return { type: "canvas", file_id: inline.fileId };
    case "MemberMention":
      return { type: "user", user_id: inline.memberId };
    case "ConversationMention":
      return { type: "channel", channel_id: inline.conversationExternalId };
    case "GroupMention":
      return { type: "usergroup", usergroup_id: inline.groupId };
    case "Broadcast":
      return { type: "broadcast", range: inline.range };
    case "Emoji":
      return {
        type: "emoji",
        name: inline.name,
        ...(inline.skinTone === undefined
          ? {}
          : { skin_tone: inline.skinTone }),
      };
    case "Date":
      return {
        type: "date",
        timestamp: Math.floor(inline.at.getTime() / 1000),
        format: inline.format,
        fallback: inline.fallback,
      };
    case "Color":
      return { type: "color", value: inline.value };
    default:
      return inline satisfies never;
  }
};

const section = (inlines: readonly Inline[]) => ({
  type: "rich_text_section" as const,
  elements: inlines.map(toInline),
});

const toElement = (block: RichTextBlock): SlackRichTextElement => {
  switch (block._tag) {
    case "Section":
      return section(block.inlines);
    case "List":
      return {
        type: "rich_text_list",
        style: block.style,
        indent: block.indent,
        ...(block.offset === undefined ? {} : { offset: block.offset }),
        elements: block.items.map(section),
      };
    case "Quote":
      return { type: "rich_text_quote", elements: block.inlines.map(toInline) };
    case "Code":
      return {
        type: "rich_text_preformatted",
        elements: block.inlines.map(toInline),
        ...(block.language === undefined ? {} : { language: block.language }),
      };
    default:
      return block satisfies never;
  }
};

export const toRichTextBlock = (content: RichText): SlackRichTextBlockOut => ({
  type: "rich_text",
  elements: content.blocks.map(toElement),
});
