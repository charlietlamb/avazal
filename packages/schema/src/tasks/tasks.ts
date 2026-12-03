import { Schema } from "effect";
import { Member } from "../chat/chat";
import {
  ConversationId,
  ExternalId,
  SlackFileId,
  SlackListItemId,
  SlackMemberId,
} from "../chat/ids";
import {
  BroadcastRange,
  mentionTargets,
  plainText,
  RichText,
} from "../chat/messages/rich-text";
import { Filter } from "../filters/filter";
import { ProviderLink } from "../providers/link";
import { IsoDay } from "../time/iso-day";
import { AgentClaim } from "./agent-claim";
import { WorkItem } from "./work";

export const TaskSourceRef = Schema.Union(
  Schema.TaggedStruct("SlackList", {
    conversationId: ConversationId,
    fileId: SlackFileId,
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
  id: Schema.String.annotations({
    description:
      "A choice in a select field. Choices values take these in ids. From lists_get.",
  }),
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
  Schema.TaggedStruct("Agent", {}),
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

export const FieldOrigin = Schema.Literal("source", "avazal", "derived");
export type FieldOrigin = typeof FieldOrigin.Type;

export const FieldSync = Schema.Struct({
  state: Schema.Literal("copying", "partial"),
  done: Schema.NonNegativeInt,
  total: Schema.NonNegativeInt,
});
export type FieldSync = typeof FieldSync.Type;

export const FieldVisibility = Schema.Struct({
  byDefault: Schema.Boolean,
  views: Schema.Record({ key: Schema.String, value: Schema.Boolean }),
}).annotations({
  description:
    "Where an Avazal field shows: per view, then byDefault for any other view.",
});
export type FieldVisibility = typeof FieldVisibility.Type;

export const isShownIn = (visibility: FieldVisibility, viewId: string) =>
  visibility.views[viewId] ?? visibility.byDefault;

export const TaskField = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "A column of the list, the fieldId item writes take. From lists_get.",
  }),
  name: Schema.String,
  type: FieldType,
  role: Schema.NullOr(FieldRole),
  editable: Schema.Boolean,
  system: Schema.Boolean,
  origin: Schema.optionalWith(FieldOrigin, { default: () => "source" }),
  sync: Schema.optionalWith(Schema.NullOr(FieldSync), { default: () => null }),
  visibility: Schema.optional(FieldVisibility),
  manageable: Schema.optional(Schema.Boolean).annotations({
    description: "Whether the viewer can delete the field or change its type.",
  }),
}).annotations({
  identifier: "TaskField",
  description: "A field of a list, with its type and role.",
});
export type TaskField = typeof TaskField.Type;

export const TaskRef = Schema.Struct({
  kind: TaskRefKind,
  url: Schema.String,
  label: Schema.NullOr(Schema.String),
});
export type TaskRef = typeof TaskRef.Type;

export const FieldValueInput = Schema.Union(
  Schema.TaggedStruct("Text", { rich: RichText }),
  Schema.TaggedStruct("Choices", {
    ids: Schema.Array(Schema.String).annotations({
      description: "Choice ids from the field's options in lists_get.",
    }),
  }),
  Schema.TaggedStruct("People", { ids: Schema.Array(SlackMemberId) }),
  Schema.TaggedStruct("Date", { date: IsoDay }),
  Schema.TaggedStruct("Number", { value: Schema.Number }),
  Schema.TaggedStruct("Checkbox", { checked: Schema.Boolean }),
  Schema.TaggedStruct("Link", { url: Schema.String }),
  Schema.TaggedStruct("Contact", { value: Schema.String }),
  Schema.TaggedStruct("Refs", { refs: Schema.Array(TaskRef) }),
  Schema.TaggedStruct("Empty", {})
);

export const FieldValue = Schema.Union(
  ...FieldValueInput.members,
  Schema.TaggedStruct("Agent", { claim: AgentClaim })
);
export type FieldValue = typeof FieldValue.Type;

export const EMPTY_VALUE: FieldValue = { _tag: "Empty" };

export const TodoProgress = Schema.Literal("in_progress", "blocked");
export type TodoProgress = typeof TodoProgress.Type;

export const TodoProgressRevision = Schema.Struct({
  sourceAt: Schema.String,
  version: Schema.NonNegativeInt,
});
export type TodoProgressRevision = typeof TodoProgressRevision.Type;

export const Task = Schema.Struct({
  progressVersion: Schema.optional(Schema.NonNegativeInt),
  progress: Schema.optional(TodoProgress),
  id: SlackListItemId,
  work: Schema.optional(WorkItem),
  archived: Schema.optional(Schema.Boolean),
  values: Schema.Record({ key: Schema.String, value: FieldValue }),
  createdAt: Schema.NullOr(Schema.Date),
  createdBy: Schema.NullOr(SlackMemberId),
  updatedAt: Schema.NullOr(Schema.Date),
  comments: Schema.NullOr(Schema.NonNegativeInt),
  position: Schema.optionalWith(Schema.NullOr(Schema.Number), {
    default: () => null,
  }),
  viewPositions: Schema.optionalWith(
    Schema.Record({ key: Schema.String, value: Schema.Number }),
    { default: () => ({}) }
  ),
}).annotations({
  identifier: "Task",
  description: "A list item with its values keyed by field id.",
});
export type Task = typeof Task.Type;

export const CommentsAccess = Schema.Literal("native", "link", "none");
export type CommentsAccess = typeof CommentsAccess.Type;

export const TaskCapabilities = Schema.Struct({
  create: Schema.Boolean,
  comments: CommentsAccess,
});
export type TaskCapabilities = typeof TaskCapabilities.Type;

export const SortDirection = Schema.Literal("asc", "desc");
export type SortDirection = typeof SortDirection.Type;

export const TaskSort = Schema.Struct({
  fieldId: Schema.String.annotations({
    description: "The column to sort by, a field id from lists_get.",
  }),
  direction: SortDirection,
});
export type TaskSort = typeof TaskSort.Type;

/* A filter value naming whoever is looking at the list, as Slack's "viewer". */
export const VIEWER = "@viewer";

export const ListViewPreset = Schema.Literal("all", "open", "completed");
export type ListViewPreset = typeof ListViewPreset.Type;

export const ListViewColumn = Schema.Struct({
  fieldId: Schema.String.annotations({
    description: "A field id from lists_get.",
  }),
  visible: Schema.Boolean,
});
export type ListViewColumn = typeof ListViewColumn.Type;

export const ListView = Schema.Struct({
  id: Schema.String.annotations({
    description: "A saved view of the list. From lists_get.",
  }),
  name: Schema.String,
  kind: Schema.Literal("table", "board"),
  preset: Schema.NullOr(ListViewPreset),
  columns: Schema.Array(ListViewColumn),
  filters: Schema.Array(Filter),
  sorts: Schema.Array(TaskSort),
  groupBy: Schema.NullOr(Schema.String),
  showCompleted: Schema.Boolean,
});
export type ListView = typeof ListView.Type;

export const TaskSource = Schema.Struct({
  progressEditable: Schema.optional(Schema.Boolean),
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
  filters: Schema.Array(Filter),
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
  fieldId: Schema.String.annotations({
    description: "The column to change, a field id from lists_get.",
  }),
  value: FieldValue,
});
export type TaskValueUpdate = typeof TaskValueUpdate.Type;

export const TaskFilesAttach = Schema.Struct({
  fieldId: Schema.String.annotations({
    description: "A files column, a field id from lists_get.",
  }),
  fileIds: Schema.NonEmptyArray(SlackFileId),
});
export type TaskFilesAttach = typeof TaskFilesAttach.Type;

export const TaskCreate = Schema.Struct({
  values: Schema.Record({ key: Schema.String, value: FieldValue }),
});
export type TaskCreate = typeof TaskCreate.Type;

export const fieldWithRole = (
  fields: readonly TaskField[],
  role: FieldRole
): TaskField | undefined => fields.find((field) => field.role === role);

export const taskTitle = (
  fields: readonly TaskField[],
  task: Pick<Task, "values">
) => {
  const title = fieldWithRole(fields, "title");
  const value = title === undefined ? undefined : task.values[title.id];
  return value?._tag === "Text" ? plainText(value.rich) : "";
};

export const optionsOf = (field: TaskField): readonly ChoiceOption[] =>
  field.type._tag === "Choice" ? field.type.options : [];

export const taskDone = (
  fields: readonly TaskField[],
  task: Pick<Task, "values">
): boolean | null => {
  const checkbox = fieldWithRole(fields, "done");
  if (checkbox !== undefined) {
    const value = task.values[checkbox.id];
    return value?._tag === "Checkbox" && value.checked;
  }
  const status = fieldWithRole(fields, "status");
  const chosen = status === undefined ? undefined : task.values[status.id];
  return status === undefined || chosen?._tag !== "Choices"
    ? null
    : chosen.ids.some(
        (id) =>
          optionsOf(status).find((option) => option.id === id)?.group === "done"
      );
};

const NOT_STARTED: ReadonlySet<ChoiceGroup | null> = new Set([
  "backlog",
  "todo",
]);

export const startedUpdate = (
  fields: readonly TaskField[],
  task: Pick<Task, "values">
): TaskValueUpdate | undefined => {
  const status = fieldWithRole(fields, "status");
  if (status === undefined || !status.editable) {
    return;
  }
  const options = optionsOf(status);
  const doing = options.find(({ group }) => group === "doing");
  const value = task.values[status.id];
  const chosen = value?._tag === "Choices" ? value.ids : [];
  const notStarted = chosen.every((id) =>
    NOT_STARTED.has(options.find((option) => option.id === id)?.group ?? null)
  );
  return doing === undefined || !notStarted
    ? undefined
    : { fieldId: status.id, value: { _tag: "Choices", ids: [doing.id] } };
};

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
  Agent: "Agent",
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
    case "Choices":
    case "Date":
    case "Number":
    case "Checkbox":
    case "Link":
    case "Contact":
    case "Refs":
    case "Agent":
    case "Empty":
      return [];
    default:
      return value satisfies never;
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
