import type { CardField as CardFieldSchema } from "@avazal/schema/chat-message";
import { type RichText, textSection } from "@avazal/schema/chat-rich-text";

export type CardField = typeof CardFieldSchema.Type;

export const fieldValue = (value: CardField["value"]): RichText =>
  typeof value === "string" ? textSection(value) : value;

export const fieldText = (field: CardField) =>
  typeof field.value === "string" ? field.value : null;
