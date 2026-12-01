import type {
  FieldType,
  ListFieldKind,
  NewListField,
  TaskRefKind,
} from "@avazal/schema/tasks/tasks";

export interface ListFieldType {
  readonly id: string;
  readonly kind: ListFieldKind;
  readonly label: string;
  readonly multi: boolean;
  readonly options: readonly string[];
}

const entry = (
  id: string,
  label: string,
  kind: ListFieldKind,
  extra: Partial<Pick<ListFieldType, "multi" | "options">> = {}
): ListFieldType => ({ id, label, kind, multi: false, options: [], ...extra });

export const STARTER_OPTIONS = ["Option 1", "Option 2"];

export const LIST_FIELD_TYPES: readonly ListFieldType[] = [
  entry("text", "Text", "text"),
  entry("number", "Number", "number"),
  entry("status", "Status", "select", {
    options: ["Not started", "In progress", "Done"],
  }),
  entry("select", "Single select", "select", { options: STARTER_OPTIONS }),
  entry("multi_select", "Multi select", "select", {
    multi: true,
    options: STARTER_OPTIONS,
  }),
  entry("person", "Person", "person"),
  entry("people", "People", "person", { multi: true }),
  entry("date", "Date", "date"),
  entry("checkbox", "Checkbox", "checkbox"),
  entry("rating", "Rating", "rating"),
  entry("vote", "Vote", "vote"),
  entry("link", "Link", "link"),
  entry("email", "Email", "email"),
  entry("phone", "Phone", "phone"),
  entry("message", "Message", "message"),
  entry("channel", "Channel", "channel"),
  entry("canvas", "Canvas", "canvas"),
  entry("attachment", "Attachment", "attachment"),
  entry("reference", "Reference", "reference"),
  entry("created_by", "Created by", "created_by"),
  entry("last_edited_by", "Last edited by", "last_edited_by"),
  entry("created_time", "Created time", "created_time"),
  entry("last_edited_time", "Last edited time", "last_edited_time"),
];

export interface FieldDraft {
  readonly key: string;
  readonly name: string;
  readonly options: string;
  readonly type: ListFieldType;
}

export const draftField = (
  type: ListFieldType,
  name = type.label
): FieldDraft => ({
  key: crypto.randomUUID(),
  name,
  options: type.options.join(", "),
  type,
});

export const retype = (draft: FieldDraft, type: ListFieldType): FieldDraft => ({
  ...draft,
  name: draft.name === draft.type.label ? type.label : draft.name,
  options: type.options.join(", "),
  type,
});

export const hasOptions = (type: ListFieldType) => type.kind === "select";

const typeWithId = (id: string): ListFieldType =>
  LIST_FIELD_TYPES.find((type) => type.id === id) ?? LIST_FIELD_TYPES[0];

export const starterFields = (): readonly FieldDraft[] => [
  draftField(typeWithId("status")),
  draftField(typeWithId("person"), "Assignee"),
  draftField(typeWithId("date"), "Due date"),
];

export const newListField = (draft: FieldDraft): NewListField => ({
  name: draft.name.trim() || draft.type.label,
  kind: draft.type.kind,
  multi: draft.type.multi,
  options: hasOptions(draft.type)
    ? draft.options
        .split(",")
        .map((option) => option.trim())
        .filter(Boolean)
    : [],
});

const REF_KINDS: Readonly<Record<TaskRefKind, ListFieldKind>> = {
  message: "message",
  file: "attachment",
  canvas: "canvas",
  record: "reference",
  channel: "channel",
};

export const listKindOf = (type: FieldType): ListFieldKind | null => {
  switch (type._tag) {
    case "Text":
      return "text";
    case "Number":
      return "number";
    case "Date":
      return "date";
    case "Checkbox":
      return "checkbox";
    case "Rating":
      return "rating";
    case "Vote":
      return "vote";
    case "Link":
      return "link";
    case "Choice":
      return "select";
    case "Person":
      return "person";
    case "Contact":
      return type.kind;
    case "Ref":
      return type.accepts === undefined ? "reference" : REF_KINDS[type.accepts];
    case "Agent":
    case "Unknown":
      return null;
    default:
      return type satisfies never;
  }
};
