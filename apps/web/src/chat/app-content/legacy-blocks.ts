import type { Card } from "@avazal/schema/chat/messages/message";
import {
  plainRichText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { AppBlock } from "@/chat/app-content/app-content";

type LegacyCard = typeof Card.Type;

const titleText = (card: LegacyCard, title: string): RichText => {
  const style = { bold: true };
  return {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          card.titleUrl === null
            ? { _tag: "Text", text: title, style }
            : { _tag: "Link", url: card.titleUrl, text: title, style },
        ],
      },
    ],
  };
};

const text = (content: RichText): AppBlock => ({
  kind: "text",
  accessory: null,
  text: content,
});

export const legacyBlocks = (
  card: LegacyCard,
  footer: string
): readonly AppBlock[] => [
  ...(card.title === null ? [] : [text(titleText(card, card.title))]),
  ...(card.text === null ? [] : [text(card.text)]),
  {
    kind: "fields",
    fields: card.fields.map((field) => ({
      label: field.title,
      value:
        typeof field.value === "string"
          ? plainRichText(field.value)
          : field.value,
    })),
  },
  ...(card.imageUrl === null
    ? []
    : [
        {
          kind: "image" as const,
          alt: card.title ?? "",
          source: { kind: "url" as const, url: card.imageUrl },
          title: null,
        },
      ]),
  ...(footer === ""
    ? []
    : [
        {
          kind: "context" as const,
          elements: [{ kind: "text" as const, text: plainRichText(footer) }],
        },
      ]),
];

export const legacyFrame = (card: LegacyCard) => ({
  source: card.authorName,
  iconUrl: card.authorIconUrl ?? card.footerIconUrl ?? null,
  color: card.color,
});
