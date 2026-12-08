import {
  type FieldType,
  type FieldVisibility,
  isShownIn,
  type TaskField,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks/tasks";
import {
  type NewTodoField,
  type ShowIn,
  type TodoFieldKind,
  type TodoFieldPatch,
  type TodoFieldVisibility,
  todoFieldType,
} from "@avazal/schema/tasks/todo-fields";
import { Array as Arr } from "effect";
import { isBlankValue } from "@/tasks/cells/shown-value";
import { STARTER_OPTIONS } from "@/tasks/fields/list-field-types";
import type { ViewTab } from "@/tasks/views/list-views";

export interface TodoFieldChoice {
  readonly id: string;
  readonly kind: TodoFieldKind;
  readonly label: string;
  readonly multi: boolean;
}

export type TodoTaskField = TaskField & {
  readonly visibility: FieldVisibility;
};

export interface FieldChange {
  readonly patch: TodoFieldPatch;
  readonly views: readonly TodoFieldVisibility[];
}

export type FieldEdit =
  | {
      readonly _tag: "Create";
      readonly anchor: Element;
      readonly choice: TodoFieldChoice;
    }
  | {
      readonly _tag: "Edit";
      readonly anchor: Element;
      readonly field: TaskField;
      readonly rename: boolean;
    }
  | { readonly _tag: "Delete"; readonly field: TaskField }
  | { readonly _tag: "Sync"; readonly field: TaskField };

export type FieldFormTarget = Extract<
  FieldEdit,
  { readonly _tag: "Create" | "Edit" }
>;

export interface NewField {
  readonly field: NewTodoField;
  readonly slackView: string | null;
}

const choice = (
  id: string,
  label: string,
  kind: TodoFieldKind,
  multi = false
): TodoFieldChoice => ({ id, kind, label, multi });

export const TODO_FIELD_CHOICES: readonly TodoFieldChoice[] = [
  choice("text", "Text", "text"),
  choice("number", "Number", "number"),
  choice("select", "Select", "select"),
  choice("multi_select", "Multi-select", "select", true),
  choice("person", "Person", "person"),
  choice("date", "Date", "date"),
  choice("checkbox", "Checkbox", "checkbox"),
  choice("link", "Link", "link"),
  choice("rating", "Rating", "rating"),
  choice("email", "Email", "email"),
  choice("agent", "Agent", "agent"),
];

const KIND_OF: Readonly<Record<FieldType["_tag"], TodoFieldKind | null>> = {
  Text: "text",
  Number: "number",
  Choice: "select",
  Person: "person",
  Date: "date",
  Checkbox: "checkbox",
  Link: "link",
  Contact: "email",
  Rating: "rating",
  Agent: "agent",
  Vote: null,
  Ref: null,
  Unknown: null,
};

export const choiceOf = (type: FieldType): TodoFieldChoice => {
  const multi =
    (type._tag === "Choice" || type._tag === "Person") && type.multi;
  return (
    TODO_FIELD_CHOICES.find(
      (entry) =>
        entry.kind === KIND_OF[type._tag] &&
        entry.multi === (entry.kind === "select" && multi)
    ) ?? TODO_FIELD_CHOICES[0]
  );
};

export const isTodoField = (field: TaskField): field is TodoTaskField =>
  field.visibility !== undefined;

export const isSlackField = (field: TaskField) =>
  field.origin === "source" && field.manageable !== undefined;

export const isManagedField = (field: TaskField) =>
  isTodoField(field) || isSlackField(field);

const optionsOf = (picked: TodoFieldChoice, from?: FieldType) => {
  if (picked.kind !== "select") {
    return [];
  }
  return from?._tag === "Choice"
    ? from.options.map((option) => option.label)
    : STARTER_OPTIONS;
};

export const newTodoField = (
  name: string,
  picked: TodoFieldChoice,
  showIn: ShowIn
): NewTodoField => ({
  name: name.trim() || picked.label,
  kind: picked.kind,
  multi: picked.multi,
  options: optionsOf(picked),
  showIn,
});

export const typeChange = (
  picked: TodoFieldChoice,
  from: FieldType
): FieldChange => ({
  patch: {
    type: todoFieldType({
      kind: picked.kind,
      multi: picked.multi,
      options: optionsOf(picked, from),
    }),
  },
  views: [],
});

export const showTabs = (tabs: readonly ViewTab[]) =>
  tabs.filter((tab) => tab.preset !== "archived");

export const showsIn = (showIn: ShowIn, tabId: string) =>
  showIn === "all" || showIn.includes(tabId);

export const showInOf = (
  visibility: FieldVisibility,
  tabs: readonly ViewTab[]
): ShowIn => {
  const shown = tabs
    .filter((tab) => isShownIn(visibility, tab.id))
    .map((tab) => tab.id);
  const everywhere = visibility.byDefault && shown.length === tabs.length;
  return everywhere || !Arr.isNonEmptyReadonlyArray(shown) ? "all" : shown;
};

export const toggleShowIn = (
  showIn: ShowIn,
  tabId: string,
  tabs: readonly ViewTab[]
): ShowIn => {
  const shown = tabs
    .map((tab) => tab.id)
    .filter((id) => (id === tabId) !== showsIn(showIn, id));
  return Arr.isNonEmptyReadonlyArray(shown) ? shown : showIn;
};

export const showInLabel = (showIn: ShowIn, tabs: readonly ViewTab[]) => {
  if (showIn === "all") {
    return "All views";
  }
  const shown = new Set(showIn);
  return tabs
    .filter((tab) => shown.has(tab.id))
    .map((tab) => tab.label)
    .join(", ");
};

const sameShowIn = (left: ShowIn, right: ShowIn, tabs: readonly ViewTab[]) =>
  (left === "all") === (right === "all") &&
  tabs.every((tab) => showsIn(left, tab.id) === showsIn(right, tab.id));

export const editOf = (
  field: TaskField,
  edit: {
    readonly choice: TodoFieldChoice;
    readonly name: string;
    readonly showIn: ShowIn;
  },
  tabs: readonly ViewTab[]
): FieldChange => {
  const name = edit.name.trim();
  const moved =
    field.visibility !== undefined &&
    !sameShowIn(showInOf(field.visibility, tabs), edit.showIn, tabs);
  return {
    patch: {
      ...(name === "" || name === field.name ? {} : { name }),
      ...(edit.choice === choiceOf(field.type)
        ? {}
        : typeChange(edit.choice, field.type).patch),
      ...(moved ? { defaultVisible: edit.showIn === "all" } : {}),
    },
    views: moved
      ? tabs.map((tab) => ({
          viewId: tab.id,
          visible: showsIn(edit.showIn, tab.id),
        }))
      : [],
  };
};

export const hasChange = ({ patch, views }: FieldChange) =>
  Object.keys(patch).length > 0 || views.length > 0;

export const fieldAfter = (
  field: TaskField,
  { patch, views }: FieldChange
): TaskField => ({
  ...field,
  name: patch.name ?? field.name,
  type: patch.type ?? field.type,
  visibility:
    field.visibility === undefined
      ? undefined
      : {
          byDefault: patch.defaultVisible ?? field.visibility.byDefault,
          views: {
            ...field.visibility.views,
            ...Object.fromEntries(
              views.map((view) => [view.viewId, view.visible])
            ),
          },
        },
});

export const withSharedVisibility = (
  view: TaskView,
  fields: readonly TaskField[],
  tabId: string
): TaskView => {
  const shared = fields.filter(isTodoField);
  const ids = new Set<string>(shared.map((field) => field.id));
  return {
    ...view,
    hidden: [
      ...view.hidden.filter((id) => !ids.has(id)),
      ...shared
        .filter((field) => !isShownIn(field.visibility, tabId))
        .map((field) => field.id),
    ],
  };
};

export const listEditable = (source: TaskSource) =>
  source.capabilities.create || source.fields.some((field) => field.editable);

export const valueCount = (
  source: Pick<TaskSource, "tasks">,
  field: TaskField
) =>
  source.tasks.filter((task) => !isBlankValue(field, task.values[field.id]))
    .length;

const valuesOf = (count: number) =>
  count === 0 ? "" : ` and its ${count} ${count === 1 ? "value" : "values"}`;

export const deleteNotice = (field: TaskField, count: number) =>
  isSlackField(field)
    ? `Removes the ${field.name} column${valuesOf(count)} from the Slack list, for everyone in Slack and Avazal. This can't be undone.`
    : `Removes the field${valuesOf(count)} from every view, for everyone. It's only in Avazal, so Slack isn't touched. This can't be undone.`;

export const SLACK_FIELDS_DESKTOP_ONLY =
  "Slack fields change only in the desktop app";
const TEXT_ONLY = "Slack sync supports text fields for now";

export interface SyncRow {
  readonly checked: boolean;
  readonly reason: string | null;
  readonly value: string;
}

export const syncRowOf = (
  field: TaskField | null,
  kind: TodoFieldKind,
  canAskSlack: boolean
): SyncRow => {
  if (field !== null && isSlackField(field)) {
    return {
      checked: true,
      reason: "Delete the column to take it out of Slack",
      value: "In Slack",
    };
  }
  if (!canAskSlack) {
    return {
      checked: false,
      reason: "Slack adds columns only in the desktop app",
      value: "Desktop app only",
    };
  }
  if (kind !== "text") {
    return { checked: false, reason: TEXT_ONLY, value: "Text only" };
  }
  if (field?.manageable === false) {
    return {
      checked: false,
      reason: "Only the field's creator can sync it to Slack",
      value: "Only in Avazal",
    };
  }
  return { checked: false, reason: null, value: "Only in Avazal" };
};

export const choiceUnavailable = (
  picked: TodoFieldChoice,
  fields: readonly TaskField[]
) =>
  picked.kind === "agent" && fields.some((field) => field.type._tag === "Agent")
    ? "This list already has an Agent field"
    : null;

const slackBlocked = (
  canAskSlack: boolean,
  field: TaskField,
  owner: string
) => {
  if (!canAskSlack) {
    return SLACK_FIELDS_DESKTOP_ONLY;
  }
  return field.manageable === false ? owner : null;
};

export const renameBlocked = (field: TaskField, canAskSlack: boolean) =>
  isSlackField(field) && !canAskSlack ? SLACK_FIELDS_DESKTOP_ONLY : null;

export const retypeBlocked = (
  source: Pick<TaskSource, "tasks">,
  field: TaskField,
  canAskSlack: boolean
) => {
  if (isSlackField(field)) {
    return (
      slackBlocked(
        canAskSlack,
        field,
        "Only the list owner can change types"
      ) ?? TEXT_ONLY
    );
  }
  if (field.manageable === false) {
    return "Only the field's creator can change its type";
  }
  return valueCount(source, field) > 0
    ? "Clear the field's values to change its type"
    : null;
};

export const deleteBlocked = (field: TaskField, canAskSlack: boolean) => {
  if (isSlackField(field)) {
    return slackBlocked(
      canAskSlack,
      field,
      "Only the field's creator or the list owner can delete it"
    );
  }
  return field.manageable === false
    ? "Only the field's creator can delete it"
    : null;
};

export const syncBlocked = (field: TaskField) => {
  if (field.type._tag !== "Text") {
    return TEXT_ONLY;
  }
  return field.manageable === false
    ? "Only the field's creator can sync it to Slack"
    : null;
};

export const slackViewOf = (source: TaskSource, tab: ViewTab) =>
  tab.slack?.id ?? source.defaultView ?? source.views[0]?.id ?? null;

export const slackViewNames = (source: TaskSource, field: TaskField) =>
  source.views
    .filter(
      (view) =>
        field.visibility === undefined || isShownIn(field.visibility, view.id)
    )
    .map((view) => view.name)
    .join(", ");
