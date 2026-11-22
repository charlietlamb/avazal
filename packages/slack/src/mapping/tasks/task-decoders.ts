import { plainText } from "@avazal/schema/chat/messages/rich-text";
import {
  type ContactKind,
  EMPTY_VALUE,
  type FieldValue,
} from "@avazal/schema/tasks/tasks";
import { Option } from "effect";
import type { SlackListField } from "../../schemas/surfaces";
import { toIds } from "../ids";
import { numbers, orEmpty, record, strings } from "../lists/list-values";
import { fromRichTextBlocks } from "../rich-text/rich-text";

const DAY = /^\d{4}-\d{2}-\d{2}/;

export const decodeText = (field: SlackListField): FieldValue => {
  const rich = Array.isArray(field.rich_text)
    ? fromRichTextBlocks(field.rich_text)
    : Option.none();
  if (Option.isSome(rich)) {
    return plainText(rich.value).trim() === ""
      ? EMPTY_VALUE
      : { _tag: "Text", rich: rich.value };
  }
  const text = field.text ?? strings(field.value)[0] ?? "";
  return text === ""
    ? EMPTY_VALUE
    : {
        _tag: "Text",
        rich: {
          blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
        },
      };
};

export const decodeChoices = (field: SlackListField): FieldValue =>
  orEmpty(
    field.select ?? numbers(field.number ?? field.value).map(String),
    (ids) => ({ _tag: "Choices", ids })
  );

export const decodePeople = (field: SlackListField): FieldValue =>
  orEmpty(toIds(field.user ?? strings(field.value)), (ids) => ({
    _tag: "People",
    ids,
  }));

const dayOf = (field: SlackListField): string | null => {
  const raw = field.date?.[0] ?? strings(field.value)[0];
  if (raw !== undefined) {
    return DAY.exec(raw)?.[0] ?? null;
  }
  const seconds = numbers(field.timestamp ?? field.value)[0];
  return seconds === undefined
    ? null
    : new Date(seconds * 1000).toISOString().slice(0, 10);
};

export const decodeDate = (field: SlackListField): FieldValue => {
  const day = dayOf(field);
  return day === null ? EMPTY_VALUE : { _tag: "Date", date: day };
};

export const decodeNumber = (field: SlackListField): FieldValue => {
  const value = numbers(field.number ?? field.rating ?? field.value)[0];
  return value === undefined ? EMPTY_VALUE : { _tag: "Number", value };
};

export const decodeContact =
  (kind: ContactKind) =>
  (field: SlackListField): FieldValue => {
    const value = strings(field[kind] ?? field.text ?? field.value)[0];
    return value === undefined ? EMPTY_VALUE : { _tag: "Contact", value };
  };

export const decodeCheckbox = (field: SlackListField): FieldValue => ({
  _tag: "Checkbox",
  checked: field.checkbox ?? field.value === true,
});

export const decodeLink = (field: SlackListField): FieldValue => {
  const first = Array.isArray(field.link) ? record(field.link[0]) : null;
  const url =
    (typeof first?.original_url === "string" ? first.original_url : null) ??
    strings(field.link ?? field.value)[0];
  return url === undefined || url === null
    ? EMPTY_VALUE
    : { _tag: "Link", url };
};
