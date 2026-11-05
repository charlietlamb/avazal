import { plainText } from "@avazal/schema/chat-rich-text";
import { EMPTY_VALUE, type FieldKind, FieldValue } from "@avazal/schema/tasks";
import { Schema } from "effect";
import { parseTaskDate } from "@/tasks/task-date";

export type InputKind = Extract<FieldKind, "Text" | "Date" | "Number" | "Link">;

export const valueInput = (value: FieldValue | undefined) => {
  switch (value?._tag) {
    case "Text":
      return plainText(value.rich);
    case "Number":
      return String(value.value);
    case "Date":
      return value.date;
    case "Link":
      return value.url;
    default:
      return "";
  }
};

const text = (value: string): FieldValue => ({
  _tag: "Text",
  rich: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
  },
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
    case "Number": {
      const value = Number(input.replaceAll(",", ""));
      return Number.isFinite(value) ? { _tag: "Number", value } : null;
    }
    default: {
      const date = parseTaskDate(input, year);
      return date === null ? null : { _tag: "Date", date };
    }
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
]);

export const isInputKind = (kind: FieldKind): kind is InputKind =>
  INPUT_KINDS.has(kind);
