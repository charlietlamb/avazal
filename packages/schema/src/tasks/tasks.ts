import { Schema } from "effect";
import { Member } from "../chat/chat";
import { ConversationId, ExternalId } from "../chat/ids";
import {
  BroadcastRange,
  mentionTargets,
  RichText,
} from "../chat/messages/rich-text";
import { ProviderLink } from "../providers/link";
import { WorkItem } from "./work";

export const TaskSourceRef = Schema.Union(
  Schema.TaggedStruct("SlackList", {
    conversationId: ConversationId,
    fileId: ExternalId,
  })
);
export type TaskSourceRef = typeof TaskSourceRef.Type;

export const taskSourceKey = (ref: TaskSourceRef) => `slack-list:${ref.fileId}`;

export const taskViewKey = (ref: TaskSourceRef, viewId?: string) =>
  viewId === undefined ? taskSourceKey(ref) : `${taskSourceKey(ref)}:${viewId}`;

export const FieldRole = Schema.Literal(
  "title",
  "done",
  "assignee",
  "due",
  "priority",
  "status"
);
export type FieldRole = typeof FieldRole.Type;

export const ChoiceGroup = Schema.Literal(
  "backlog",
  "todo",
  "doing",
  "done",
  "canceled"
);
export type ChoiceGroup = typeof ChoiceGroup.Type;

export const ChoiceOption = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  color: Schema.NullOr(Schema.String),
  group: Schema.NullOr(ChoiceGroup),
});
export type ChoiceOption = typeof ChoiceOption.Type;

export const ChoiceVariant = Schema.Literal("select", "status", "priority");
export type ChoiceVariant = typeof ChoiceVariant.Type;

export const TaskRefKind = Schema.Literal(
  "message",
  "file",
  "canvas",
  "record",
  "channel"
);
export type TaskRefKind = typeof TaskRefKind.Type;

export const ContactKind = Schema.Literal("email", "phone");
export type ContactKind = typeof ContactKind.Type;

export const FieldType = Schema.Union(
  Schema.TaggedStruct("Text", {}),
  Schema.TaggedStruct("Choice", {
    variant: ChoiceVariant,
    multi: Schema.Boolean,
    options: Schema.Array(ChoiceOption),
  }),
  Schema.TaggedStruct("Person", { multi: Schema.Boolean }),
  Schema.TaggedStruct("Date", {}),
  Schema.TaggedStruct("Number", {}),
  Schema.TaggedStruct("Checkbox", {}),
  Schema.TaggedStruct("Rating", { max: Schema.Int }),
  Schema.TaggedStruct("Vote", {}),
  Schema.TaggedStruct("Link", {}),
  Schema.TaggedStruct("Contact", { kind: ContactKind }),
  Schema.TaggedStruct("Ref", { accepts: Schema.optional(TaskRefKind) }),
  Schema.TaggedStruct("Unknown", { label: Schema.String })
);
export type FieldType = typeof FieldType.Type;
export type FieldKind = FieldType["_tag"];

export const ListFieldKind = Schema.Literal(
  "text",
  "number",
  "select",
  "person",
  "date",
  "checkbox",
  "rating",
  "vote",
  "link",
  "email",
  "phone",
  "message",
  "channel",
  "canvas",
  "attachment",
  "reference",
  "created_by",
  "last_edited_by",
  "created_time",
  "last_edited_time"
);
export type ListFieldKind = typeof ListFieldKind.Type;

const FieldName = Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(80));

export const NewListField = Schema.Struct({
  name: FieldName,
  kind: ListFieldKind,
  multi: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  options: Schema.optionalWith(Schema.Array(FieldName), {
    default: () => [],
  }),
});
export type NewListField = typeof NewListField.Type;

export const TaskField = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: FieldType,
  role: Schema.NullOr(FieldRole),
  editable: Schema.Boolean,
  system: Schema.Boolean,
});
export type TaskField = typeof TaskField.Type;

export const TaskRef = Schema.Struct({
  kind: TaskRefKind,
  url: Schema.String,
  label: Schema.NullOr(Schema.String),
});
export type TaskRef = typeof TaskRef.Type;

export const IsoDay = Schema.String.pipe(Schema.pattern(/^\d{4}-\d{2}-\d{2}$/));

export const FieldValue = Schema.Union(
  Schema.TaggedStruct("Text", { rich: RichText }),
  Schema.TaggedStruct("Choices", { ids: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("People", { ids: Schema.Array(ExternalId) }),
  Schema.TaggedStruct("Date", { date: IsoDay }),
  Schema.TaggedStruct("Number", { value: Schema.Number }),
  Schema.TaggedStruct("Checkbox", { checked: Schema.Boolean }),
  Schema.TaggedStruct("Link", { url: Schema.String }),
  Schema.TaggedStruct("Contact", { value: Schema.String }),
  Schema.TaggedStruct("Refs", { refs: Schema.Array(TaskRef) }),
  Schema.TaggedStruct("Empty", {})
);
export type FieldValue = typeof FieldValue.Type;

export const EMPTY_VALUE: FieldValue = { _tag: "Empty" };

export const Task = Schema.Struct({
  id: ExternalId,
  work: Schema.optional(WorkItem),
  values: Schema.Record({ key: Schema.String, value: FieldValue }),
  createdAt: Schema.NullOr(Schema.Date),
  createdBy: Schema.NullOr(ExternalId),
  updatedAt: Schema.NullOr(Schema.Date),
  comments: Schema.NullOr(Schema.NonNegativeInt),
  position: Schema.optionalWith(Schema.NullOr(Schema.Number), {
    default: () => null,
  }),
  viewPositions: Schema.optionalWith(
    Schema.Record({ key: Schema.String, value: Schema.Number }),
    { default: () => ({}) }
  ),
});
export type Task = typeof Task.Type;

export const CommentsAccess = Schema.Literal("native", "link", "none");
export type CommentsAccess = typeof CommentsAccess.Type;

export const TaskCapabilities = Schema.Struct({
  create: Schema.Boolean,
  comments: CommentsAccess,
});
export type TaskCapabilities = typeof TaskCapabilities.Type;

export const FilterOp = Schema.Union(
  Schema.TaggedStruct("Is", { values: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("IsNot", { values: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("Contains", { text: Schema.String }),
  Schema.TaggedStruct("Empty", {}),
  Schema.TaggedStruct("NotEmpty", {}),
  Schema.TaggedStruct("Before", { date: IsoDay }),
  Schema.TaggedStruct("After", { date: IsoDay })
);
export type FilterOp = typeof FilterOp.Type;

export const TaskFilter = Schema.Struct({
  fieldId: Schema.String,
  op: FilterOp,
});
export type TaskFilter = typeof TaskFilter.Type;

export const SortDirection = Schema.Literal("asc", "desc");
export type SortDirection = typeof SortDirection.Type;

export const TaskSort = Schema.Struct({
  fieldId: Schema.String,
  direction: SortDirection,
});
export type TaskSort = typeof TaskSort.Type;

/* A filter value naming whoever is looking at the list, as Slack's "viewer". */
export const VIEWER = "@viewer";

export const ListViewPreset = Schema.Literal("all", "open", "completed");
export type ListViewPreset = typeof ListViewPreset.Type;

export const ListViewColumn = Schema.Struct({
  fieldId: Schema.String,
  visible: Schema.Boolean,
});
export type ListViewColumn = typeof ListViewColumn.Type;

export const ListView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  kind: Schema.Literal("table", "board"),
  preset: Schema.NullOr(ListViewPreset),
  columns: Schema.Array(ListViewColumn),
  filters: Schema.Array(TaskFilter),
  sorts: Schema.Array(TaskSort),
  groupBy: Schema.NullOr(Schema.String),
  showCompleted: Schema.Boolean,
});
export type ListView = typeof ListView.Type;

export const TaskSource = Schema.Struct({
  ref: TaskSourceRef,
  title: Schema.String,
  fields: Schema.Array(TaskField),
  tasks: Schema.Array(Task),
  members: Schema.Array(Member),
  link: Schema.NullOr(ProviderLink),
  capabilities: TaskCapabilities,
  views: Schema.optionalWith(Schema.Array(ListView), { default: () => [] }),
  defaultView: Schema.optionalWith(Schema.NullOr(Schema.String), {
    default: () => null,
  }),
});
export type TaskSource = typeof TaskSource.Type;

export const TaskView = Schema.Struct({
  filters: Schema.Array(TaskFilter),
  sorts: Schema.Array(TaskSort),
  groupBy: Schema.NullOr(Schema.String),
  collapsed: Schema.Array(Schema.String),
  hidden: Schema.Array(Schema.String),
  frozen: Schema.NonNegativeInt,
  widths: Schema.Record({ key: Schema.String, value: Schema.Int }),
  edited: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
export type TaskView = typeof TaskView.Type;

export const DEFAULT_TASK_VIEW: TaskView = {
  filters: [],
  sorts: [],
  groupBy: null,
  collapsed: [],
  hidden: [],
  frozen: 1,
  widths: {},
  edited: false,
};

export const TaskValueUpdate = Schema.Struct({
  fieldId: Schema.String,
  value: FieldValue,
});
export type TaskValueUpdate = typeof TaskValueUpdate.Type;

export const TaskCreate = Schema.Struct({
  values: Schema.Record({ key: Schema.String, value: FieldValue }),
});
export type TaskCreate = typeof TaskCreate.Type;

export const fieldWithRole = (
  fields: readonly TaskField[],
  role: FieldRole
): TaskField | undefined => fields.find((field) => field.role === role);

const VALUE_FOR: Readonly<Record<FieldKind, FieldValue["_tag"]>> = {
  Text: "Text",
  Choice: "Choices",
  Person: "People",
  Date: "Date",
  Number: "Number",
  Checkbox: "Checkbox",
  Rating: "Number",
  Vote: "Number",
  Link: "Link",
  Contact: "Contact",
  Ref: "Refs",
  Unknown: "Text",
};

export const valueFits = (type: FieldType, value: FieldValue) =>
  value._tag === "Empty" || VALUE_FOR[type._tag] === value._tag;

const NOT_MEMBERS: ReadonlySet<string> = new Set(BroadcastRange.literals);

const valueMemberIds = (value: FieldValue): readonly string[] => {
  switch (value._tag) {
    case "People":
      return value.ids;
    case "Text":
      return mentionTargets(value.rich).filter(
        (target) => !(NOT_MEMBERS.has(target) || target.startsWith("group:"))
      );
    default:
      return [];
  }
};

export const taskMemberIds = (tasks: readonly Task[]): readonly ExternalId[] =>
  [
    ...new Set(
      tasks.flatMap((task) => [
        ...(task.createdBy === null ? [] : [task.createdBy]),
        ...Object.values(task.values).flatMap(valueMemberIds),
      ])
    ),
  ].map((memberId) => ExternalId.make(memberId));
