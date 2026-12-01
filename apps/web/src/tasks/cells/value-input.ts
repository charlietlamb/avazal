import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import {
  EMPTY_VALUE,
  type FieldKind,
  FieldValue,
} from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { parseTaskDate } from "@/tasks/cells/task-date";

export type InputKind = Extract<
  FieldKind,
  "Text" | "Date" | "Number" | "Link" | "Contact"
>;

export const valueInput = (value: FieldValue | undefined) => {
  switch (value?._tag) {
    case "Text":
      return displayText(value.rich);
    case "Number":
      return String(value.value);
    case "Date":
      return value.date;
    case "Link":
      return value.url;
    case "Contact":
      return value.value;
    case "Choices":
    case "People":
    case "Checkbox":
    case "Refs":
    case "Agent":
    case "Empty":
    case undefined:
      return "";
    default:
      return value satisfies never;
  }
};

const text = (value: string): FieldValue => ({
  _tag: "Text",
  rich: textSection(value),
});

export const parseValueInput = (
  kind: InputKind,
  raw: string,
  year: number
): FieldValue | null => {
  const input = raw.trim();
  if (input === "") {
    return EMPTY_VALUE;
  }
  switch (kind) {
    case "Text":
      return text(input);
    case "Link":
      return { _tag: "Link", url: input };
    case "Contact":
      return { _tag: "Contact", value: input };
    case "Number": {
      const value = Number(input.replaceAll(",", ""));
      return Number.isFinite(value) ? { _tag: "Number", value } : null;
    }
    case "Date": {
      const date = parseTaskDate(input, year);
      return date === null ? null : { _tag: "Date", date };
    }
    default:
      return kind satisfies never;
  }
};

const equalValues = Schema.equivalence(FieldValue);

export const sameValue = (left: FieldValue | undefined, right: FieldValue) =>
  equalValues(left ?? EMPTY_VALUE, right);

const INPUT_KINDS: ReadonlySet<FieldKind> = new Set<InputKind>([
  "Text",
  "Number",
  "Date",
  "Link",
  "Contact",
]);

export const isInputKind = (kind: FieldKind): kind is InputKind =>
  INPUT_KINDS.has(kind);
