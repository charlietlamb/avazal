import { ExternalId } from "@avazal/schema/chat-ids";
import { EMPTY_RICH_TEXT, plainText } from "@avazal/schema/chat-rich-text";
import { slackConversationUrl } from "@avazal/schema/refs/parsers/slack";
import {
  type ChoiceOption,
  EMPTY_VALUE,
  type FieldRole,
  type FieldType,
  type FieldValue,
  type Task,
  type TaskField,
  type TaskRef,
  valueFits,
} from "@avazal/schema/tasks";
import { Option, Schema } from "effect";
import {
  SlackListColumn,
  type SlackListField,
  SlackListItem,
} from "../schemas/surfaces";
import { toIds } from "./ids";
import { fromRichTextBlocks } from "./rich-text";
import { toRichTextBlock } from "./to-rich-text-block";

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

const DAY = /^\d{4}-\d{2}-\d{2}/;
const PRIORITY = /priority/i;
const RATING_MAX = 5;

const StringOrList = Schema.Union(Schema.String, Schema.Array(Schema.Unknown));
const NumberOrList = Schema.Union(Schema.Number, Schema.Array(Schema.Unknown));
const ListRecordValue = Schema.Record({
  key: Schema.String,
  value: Schema.Unknown,
});

const decodeStringOrList = Schema.decodeUnknownOption(StringOrList);
const decodeNumberOrList = Schema.decodeUnknownOption(NumberOrList);
const isString = Schema.is(Schema.String);
const isFiniteNumber = Schema.is(Schema.Finite);

const strings = (value: unknown): readonly string[] =>
  Option.match(decodeStringOrList(value), {
    onNone: () => [],
    onSome: (decoded) =>
      isString(decoded)
        ? [decoded].filter((entry) => entry !== "")
        : decoded.filter(isString),
  });

const numbers = (value: unknown): readonly number[] =>
  Option.match(decodeNumberOrList(value), {
    onNone: () => [],
    onSome: (decoded) =>
      (isFiniteNumber(decoded) ? [decoded] : decoded).filter(isFiniteNumber),
  });

const record = (value: unknown): Readonly<Record<string, unknown>> | null =>
  Option.getOrNull(Schema.decodeUnknownOption(ListRecordValue)(value));

const orEmpty = <A>(
  values: readonly A[],
  make: (values: readonly A[]) => FieldValue
) => (values.length === 0 ? EMPTY_VALUE : make(values));

const decodeText = (field: SlackListField): FieldValue => {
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

const decodeChoices = (field: SlackListField): FieldValue =>
  orEmpty(
    field.select ?? numbers(field.number ?? field.value).map(String),
    (ids) => ({ _tag: "Choices", ids })
  );

const decodePeople = (field: SlackListField): FieldValue =>
  orEmpty(toIds(field.user ?? strings(field.value)), (ids) => ({
    _tag: "People",
    ids,
  }));

const dayOf = (field: SlackListField): string | null => {
  const raw = field.date?.[0] ?? strings(field.value)[0];
  if (raw !== undefined) {
    return DAY.exec(raw)?.[0] ?? null;
  }
  const seconds = numbers(field.value)[0];
  return seconds === undefined
    ? null
    : new Date(seconds * 1000).toISOString().slice(0, 10);
};

const decodeDate = (field: SlackListField): FieldValue => {
  const day = dayOf(field);
  return day === null ? EMPTY_VALUE : { _tag: "Date", date: day };
};

const decodeNumber = (field: SlackListField): FieldValue => {
  const value = numbers(field.number ?? field.rating ?? field.value)[0];
  return value === undefined ? EMPTY_VALUE : { _tag: "Number", value };
};

const decodeCheckbox = (field: SlackListField): FieldValue => ({
  _tag: "Checkbox",
  checked: field.checkbox ?? field.value === true,
});

const decodeLink = (field: SlackListField): FieldValue => {
  const first = Array.isArray(field.link) ? record(field.link[0]) : null;
  const url =
    (typeof first?.original_url === "string" ? first.original_url : null) ??
    strings(field.link ?? field.value)[0];
  return url === undefined || url === null
    ? EMPTY_VALUE
    : { _tag: "Link", url };
};

const messageRef = (value: unknown): TaskRef | null => {
  const message = record(value);
  const channel = message?.channel_id;
  const ts = message?.ts ?? message?.message_ts;
  return typeof channel === "string" && typeof ts === "string"
    ? {
        kind: "message",
        url: slackConversationUrl("app", channel, ts),
        label: null,
      }
    : null;
};

const fileRef = (fileId: unknown, kind: TaskRef["kind"]): TaskRef | null =>
  typeof fileId === "string" && fileId !== ""
    ? { kind, url: `https://app.slack.com/files/_/${fileId}`, label: null }
    : null;

const referenceRef = (value: unknown): TaskRef | null => {
  const entry = record(value);
  if (entry === null) {
    return null;
  }
  if (entry.message !== undefined) {
    return messageRef(entry.message);
  }
  if (entry.file !== undefined) {
    return fileRef(record(entry.file)?.file_id, "file");
  }
  if (entry.canvas_section !== undefined) {
    return fileRef(record(entry.canvas_section)?.canvas_id, "canvas");
  }
  return null;
};

const idOf = (entry: unknown, keys: readonly string[]): string | null => {
  if (typeof entry === "string") {
    return entry === "" ? null : entry;
  }
  const found = keys
    .map((key) => record(entry)?.[key])
    .find(
      (value): value is string => typeof value === "string" && value !== ""
    );
  return found ?? null;
};

const messageEntryRef = (entry: unknown): TaskRef | null => {
  const url = idOf(entry, ["permalink", "value", "url"]);
  return url?.startsWith("https://")
    ? { kind: "message", url, label: null }
    : messageRef(entry);
};

const channelRef = (entry: unknown): TaskRef | null => {
  const channel = idOf(entry, ["channel_id", "id", "value"]);
  return channel === null
    ? null
    : {
        kind: "channel",
        url: slackConversationUrl("app", channel, null),
        label: null,
      };
};

const fileEntryRef =
  (kind: TaskRef["kind"]) =>
  (entry: unknown): TaskRef | null =>
    fileRef(idOf(entry, ["file_id", "canvas_id", "id", "value"]), kind);

const refsOf = (
  entries: readonly unknown[] | undefined,
  toRef: (entry: unknown) => TaskRef | null
): readonly TaskRef[] => (entries ?? []).flatMap((entry) => toRef(entry) ?? []);

const decodeRefs = (field: SlackListField): FieldValue =>
  orEmpty(
    [
      ...refsOf(field.reference, referenceRef),
      ...refsOf(field.message, messageEntryRef),
      ...refsOf(field.attachment, fileEntryRef("file")),
      ...refsOf(field.canvas, fileEntryRef("canvas")),
      ...refsOf(field.channel, channelRef),
    ],
    (refs) => ({ _tag: "Refs", refs })
  );

const choiceOptions = (column: SlackListColumn): readonly ChoiceOption[] =>
  (column.options?.choices ?? []).map((choice) => ({
    id: choice.value,
    label: choice.label ?? choice.value,
    color: choice.color ?? null,
    group: null,
  }));

const PRIORITY_OPTIONS: readonly ChoiceOption[] = [
  { id: "3", label: "High", color: null, group: null },
  { id: "2", label: "Medium", color: null, group: null },
  { id: "1", label: "Low", color: null, group: null },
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

const REFS: Codec = {
  ...base,
  type: fixed({ _tag: "Ref" }),
  decode: decodeRefs,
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
  email: TEXT,
  phone: TEXT,
  select: SELECT,
  user: PEOPLE,
  todo_assignee: role(PEOPLE, "assignee"),
  created_by: system(PEOPLE),
  last_edited_by: system(PEOPLE),
  date: DATE,
  todo_due_date: role(DATE, "due"),
  created_time: system(DATE),
  last_edited_time: system(DATE),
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
  message: REFS,
  reference: REFS,
  attachment: REFS,
  channel: REFS,
  canvas: REFS,
};

const UNKNOWN = (column: SlackListColumn): Codec => ({
  ...base,
  type: fixed({ _tag: "Unknown", label: column.type }),
  decode: decodeText,
});

const codecOf = (column: SlackListColumn): Codec =>
  SLACK_FIELDS[column.type] ?? UNKNOWN(column);

const roleOf = (column: SlackListColumn, codec: Codec): FieldRole | null => {
  if (column.is_primary_column === true) {
    return "title";
  }
  return isPriority(column) ? "priority" : codec.role;
};

export const toTaskField = (column: SlackListColumn): TaskField => {
  const codec = codecOf(column);
  return {
    id: column.id,
    name: column.name ?? column.key ?? column.id,
    type: codec.type(column),
    role: roleOf(column, codec),
    editable: codec.editable,
    system: codec.system,
  };
};

const fieldsByColumn = (columns: readonly SlackListColumn[]) =>
  new Map(columns.map((column) => [column.id, codecOf(column)]));

const dateOf = (value: unknown): Date | null => {
  const seconds = numbers(typeof value === "string" ? Number(value) : value)[0];
  return seconds === undefined ? null : new Date(seconds * 1000);
};

export const toTask = (
  columns: readonly SlackListColumn[],
  item: SlackListItem
): Task => {
  const codecs = fieldsByColumn(columns);
  const byColumn = new Map(
    item.fields.map((field) => [field.column_id, field])
  );
  return {
    id: ExternalId.make(item.id),
    values: Object.fromEntries(
      columns.map((column) => {
        const field = byColumn.get(column.id);
        const codec = codecs.get(column.id);
        return [
          column.id,
          field === undefined || codec === undefined
            ? EMPTY_VALUE
            : codec.decode(field, column),
        ];
      })
    ),
    createdAt: dateOf(item.date_created),
    createdBy:
      item.created_by === undefined ? null : ExternalId.make(item.created_by),
    updatedAt: dateOf(item.updated_timestamp),
    comments: null,
  };
};

export type CellPlan =
  | { readonly _tag: "Refused"; readonly reason: string }
  | { readonly _tag: "Cell"; readonly cell: Readonly<Record<string, unknown>> };

export const slackCell = (
  column: SlackListColumn | undefined,
  value: FieldValue
): CellPlan => {
  if (column === undefined) {
    return { _tag: "Refused", reason: "This field no longer exists" };
  }
  const codec = codecOf(column);
  if (!codec.editable || codec.key === null) {
    return { _tag: "Refused", reason: "This field can only change in Slack" };
  }
  if (!valueFits(codec.type(column), value)) {
    return {
      _tag: "Refused",
      reason: `${column.name ?? "This field"} can't hold that value`,
    };
  }
  return {
    _tag: "Cell",
    cell: { column_id: column.id, [codec.key]: codec.encode(value) },
  };
};

const ListRecord = Schema.Struct({
  record: Schema.Struct({
    record_id: Schema.String,
    fields: Schema.Array(Schema.Unknown),
  }),
  schema: Schema.Array(SlackListColumn),
});
const decodeListRecord = Schema.decodeUnknownOption(ListRecord);
const decodeListItem = Schema.decodeUnknownOption(SlackListItem);

export const listRecordTask = (raw: unknown) =>
  Option.gen(function* () {
    const { record, schema } = yield* decodeListRecord(raw);
    const item = yield* decodeListItem({
      id: record.record_id,
      fields: record.fields,
    });
    return { fields: schema.map(toTaskField), task: toTask(schema, item) };
  }).pipe(Option.getOrNull);
