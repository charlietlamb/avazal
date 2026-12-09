import { EMPTY_RICH_TEXT } from "@avazal/schema/chat/messages/rich-text";
import type {
  ChoiceOption,
  ContactKind,
  FieldRole,
  FieldType,
  FieldValue,
  TaskRefKind,
} from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId } from "@avazal/schema/tasks/tasks";
import type { ChoiceGroup } from "@avazal/search/tasks/choice-group";
import type { SlackListColumn, SlackListField } from "../../schemas/surfaces";
import { toRichTextBlock } from "../rich-text/to-rich-text-block";
import {
  decodeCheckbox,
  decodeChoices,
  decodeContact,
  decodeDate,
  decodeLink,
  decodeNumber,
  decodePeople,
  decodeText,
} from "./task-decoders";
import { decodeRefs, refIds } from "./task-refs";

interface Codec {
  readonly decode: (
    field: SlackListField,
    column: SlackListColumn
  ) => FieldValue;
  readonly editable: boolean;
  readonly encode: (value: FieldValue) => unknown;
  readonly key: string | null;
  readonly role: FieldRole | null;
  readonly system: boolean;
  readonly type: (column: SlackListColumn) => FieldType;
}

const PRIORITY = /priority/i;
const RATING_MAX = 5;

const STATUS = /\bstatus\b/i;

const STATUS_GROUPS: readonly (readonly [RegExp, ChoiceGroup])[] = [
  [/\bnot started\b|\bto ?do\b|^open$|^new$/i, "todo"],
  [/\bdone\b|\bcomplete(d)?\b|\bshipped\b|\bfinished\b|\bresolved\b/i, "done"],
  [/\bcancell?ed\b|\bwon'?t do\b|\bdropped\b/i, "canceled"],
  [/\bbacklog\b/i, "backlog"],
  [/\bin progress\b|\bdoing\b|\bstarted\b|\bin review\b/i, "doing"],
];

const PRIORITY_OPTIONS: readonly ChoiceOption[] = [
  { id: ChoiceOptionId.make("1"), label: "High", color: null, group: null },
  { id: ChoiceOptionId.make("2"), label: "Medium", color: null, group: null },
  { id: ChoiceOptionId.make("3"), label: "Low", color: null, group: null },
];

const MULTI_FORMATS: ReadonlySet<string> = new Set([
  "multi_select",
  "multi_entity",
]);

const isMulti = (column: SlackListColumn) =>
  MULTI_FORMATS.has(column.options?.format ?? "");

const isPriority = (column: SlackListColumn) =>
  column.type === "todo_priority" ||
  column.type === "priority" ||
  PRIORITY.test(column.name ?? column.key ?? "");

const isStatus = (column: SlackListColumn) =>
  column.type === "select" &&
  !isMulti(column) &&
  !isPriority(column) &&
  STATUS.test(column.name ?? column.key ?? "");

const groupOf = (label: string) =>
  STATUS_GROUPS.find(([pattern]) => pattern.test(label))?.[1] ?? null;

const choiceOptions = (column: SlackListColumn): readonly ChoiceOption[] =>
  (column.options?.choices ?? []).map((choice) => {
    const label = choice.label ?? choice.value;
    return {
      id: ChoiceOptionId.make(choice.value),
      label,
      color: choice.color ?? null,
      group: isStatus(column) ? groupOf(label) : null,
    };
  });

const richTextValue = (value: FieldValue) => [
  toRichTextBlock(value._tag === "Text" ? value.rich : EMPTY_RICH_TEXT),
];

const fixed = (type: FieldType) => () => type;

const base = {
  editable: false,
  key: null,
  role: null,
  system: false,
  encode: () => null,
} satisfies Partial<Codec>;

const TEXT: Codec = {
  ...base,
  type: fixed({ _tag: "Text" }),
  decode: decodeText,
  editable: true,
  key: "rich_text",
  encode: richTextValue,
};

const SELECT: Codec = {
  ...base,
  type: (column) => ({
    _tag: "Choice",
    variant: isPriority(column) ? "priority" : "select",
    multi: !isPriority(column) && isMulti(column),
    options: choiceOptions(column),
  }),
  decode: decodeChoices,
  editable: true,
  key: "select",
  encode: (value) => (value._tag === "Choices" ? value.ids : []),
};

const PEOPLE: Codec = {
  ...base,
  type: (column) => ({ _tag: "Person", multi: isMulti(column) }),
  decode: decodePeople,
  editable: true,
  key: "user",
  encode: (value) => (value._tag === "People" ? value.ids : []),
};

const DATE: Codec = {
  ...base,
  type: fixed({ _tag: "Date" }),
  decode: decodeDate,
  editable: true,
  key: "date",
  encode: (value) => (value._tag === "Date" ? [value.date] : []),
};

const NUMBER: Codec = {
  ...base,
  type: (column) =>
    isPriority(column)
      ? {
          _tag: "Choice",
          variant: "priority",
          multi: false,
          options: PRIORITY_OPTIONS,
        }
      : { _tag: "Number" },
  decode: (field, column) =>
    isPriority(column) ? decodeChoices(field) : decodeNumber(field),
  editable: true,
  key: "number",
  encode: (value) => {
    if (value._tag === "Choices") {
      return value.ids.map(Number).filter(Number.isFinite);
    }
    return value._tag === "Number" ? [value.value] : [];
  },
};

const CHECKBOX: Codec = {
  ...base,
  type: fixed({ _tag: "Checkbox" }),
  decode: decodeCheckbox,
  editable: true,
  key: "checkbox",
  encode: (value) => value._tag === "Checkbox" && value.checked,
};

const LINK: Codec = {
  ...base,
  type: fixed({ _tag: "Link" }),
  decode: decodeLink,
  editable: true,
  key: "link",
  encode: (value) =>
    value._tag === "Link" ? [{ original_url: value.url }] : [],
};

const CONTACT = (kind: ContactKind): Codec => ({
  ...base,
  type: fixed({ _tag: "Contact", kind }),
  decode: decodeContact(kind),
  editable: true,
  key: kind,
  encode: (value) => (value._tag === "Contact" ? [value.value] : []),
});

const refs = (accepts?: TaskRefKind): Codec => ({
  ...base,
  type: fixed(
    accepts === undefined ? { _tag: "Ref" } : { _tag: "Ref", accepts }
  ),
  decode: decodeRefs,
});

const writableRefs = (
  accepts: TaskRefKind,
  key: string,
  encode: (ids: readonly string[]) => unknown
): Codec => ({
  ...refs(accepts),
  editable: true,
  key,
  encode: (value) => encode(refIds(value, accepts)),
});

const REFERENCE: Codec = {
  ...writableRefs("file", "reference", (ids) =>
    ids.map((fileId) => ({ file: { file_id: fileId } }))
  ),
  type: fixed({ _tag: "Ref" }),
};

const TIMESTAMP: Codec = {
  ...DATE,
  key: "timestamp",
  encode: (value) =>
    value._tag === "Date" ? [Date.parse(value.date) / 1000] : [],
};

const MESSAGE: Codec = {
  ...refs("message"),
  editable: true,
  key: "message",
  encode: (value) =>
    value._tag === "Refs"
      ? value.refs.filter((ref) => ref.kind === "message").map((ref) => ref.url)
      : [],
};

const system = (codec: Codec): Codec => ({
  ...codec,
  editable: false,
  system: true,
  key: null,
});

const role = (codec: Codec, value: FieldRole): Codec => ({
  ...codec,
  role: value,
});

const SLACK_FIELDS: Readonly<Record<string, Codec>> = {
  text: TEXT,
  rich_text: TEXT,
  email: CONTACT("email"),
  phone: CONTACT("phone"),
  select: SELECT,
  user: PEOPLE,
  todo_assignee: role(PEOPLE, "assignee"),
  created_by: system(PEOPLE),
  last_edited_by: system(PEOPLE),
  date: DATE,
  todo_due_date: role(DATE, "due"),
  created_time: system(DATE),
  last_edited_time: system(DATE),
  timestamp: TIMESTAMP,
  number: NUMBER,
  rating: {
    ...NUMBER,
    type: (column) =>
      isPriority(column)
        ? NUMBER.type(column)
        : { _tag: "Rating", max: RATING_MAX },
    key: "rating",
  },
  vote: { ...system(NUMBER), type: fixed({ _tag: "Vote" }) },
  checkbox: CHECKBOX,
  todo_completed: role(CHECKBOX, "done"),
  link: LINK,
  message: MESSAGE,
  reference: REFERENCE,
  attachment: writableRefs("file", "attachment", (ids) => ids),
  channel: writableRefs("channel", "channel", (ids) => ids),
  canvas: refs("canvas"),
};

const UNKNOWN = (column: SlackListColumn): Codec => ({
  ...base,
  type: fixed({ _tag: "Unknown", label: column.type }),
  decode: decodeText,
});

export const codecOf = (column: SlackListColumn): Codec =>
  SLACK_FIELDS[column.type] ?? UNKNOWN(column);

export const roleOf = (
  column: SlackListColumn,
  codec: Codec
): FieldRole | null => {
  if (column.is_primary_column === true) {
    return "title";
  }
  if (isStatus(column)) {
    return "status";
  }
  return isPriority(column) ? "priority" : codec.role;
};
