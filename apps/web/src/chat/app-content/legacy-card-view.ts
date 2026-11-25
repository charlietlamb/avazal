import type { Card } from "@avazal/schema/chat/messages/message";
import {
  plainRichText,
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";

type LegacyCard = typeof Card.Type;

export interface LegacyField {
  readonly label: string;
  readonly value: RichText;
}

const REF = /^(#\d+|[A-Z][A-Z\d]*-\d+)\s+(\S.*)$/;

const INLINE_LENGTH = 48;

export const cardTitle = (title: string) => {
  const match = REF.exec(title);
  return match === null
    ? { ref: null, name: title }
    : { ref: match[1] ?? null, name: match[2] ?? title };
};

const fits = (field: LegacyField) => {
  const text = plainText(field.value);
  return text.length <= INLINE_LENGTH && !text.includes("\n");
};

export const cardFields = (card: LegacyCard) => {
  const fields = card.fields.map((field) => ({
    label: field.title,
    value:
      typeof field.value === "string"
        ? plainRichText(field.value)
        : field.value,
  }));
  return {
    meta: fields.filter(fits),
    wide: fields.filter((field) => !fits(field)),
  };
};

export const cardFooter = (
  card: LegacyCard,
  sender: string | null,
  stamp: string | null
) =>
  [card.footer === sender ? null : card.footer, stamp]
    .filter(Boolean)
    .join(" · ");
