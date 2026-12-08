import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  ChoiceOption,
  FieldValue,
  Task,
  TaskField,
} from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import {
  sheetTaskId,
  tasksOf,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { ROWS } from "@/components/dev/todo-sheet/todo-sheet-items";

const option = (id: string, label: string): ChoiceOption => ({
  id: ChoiceOptionId.make(id),
  label,
  color: "blue",
  group: null,
});

const choice = (
  id: string,
  name: string,
  multi: boolean,
  options: readonly ChoiceOption[]
): TaskField => ({
  id: TaskFieldId.make(id),
  name,
  type: { _tag: "Choice", variant: "select", multi, options },
  role: null,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

export const SCHEMA_FIELDS: readonly TaskField[] = [
  choice("Status", "Status", false, [
    option("todo", "Not started"),
    option("doing", "In progress"),
    option("review", "In review"),
    option("done", "Done"),
    option("legal", "Waiting on legal sign-off from the procurement team"),
    option("blocked", "🚧 Blocked · ブロック中"),
  ]),
  choice("Labels", "Labels", true, [
    option("billing", "Billing"),
    option("checkout", "Checkout"),
    option("pricing", "Pricing"),
  ]),
  choice("Stage", "Stage", false, []),
  {
    id: TaskFieldId.make("Reviewer"),
    name: "Reviewer",
    type: { _tag: "Person", multi: false },
    role: null,
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("Creator"),
    name: "Created by",
    type: { _tag: "Person", multi: false },
    role: null,
    editable: false,
    system: true,
    origin: "source",
    sync: null,
  },
];

const choices = (...ids: string[]): FieldValue => ({ _tag: "Choices", ids });
const people = (...ids: string[]): FieldValue => ({
  _tag: "People",
  ids: ids.map((id) => ExternalId.make(id)),
});

const EXTRA_VALUES: Readonly<Record<string, Task["values"]>> = {
  [sheetTaskId(1)]: {
    Status: choices("doing"),
    Labels: choices("billing", "pricing", "Col0GONE", "checkout"),
    Reviewer: people("U0TANVIR5"),
    Creator: people("U0CHARLIE"),
  },
  [sheetTaskId(2)]: {
    Status: choices("Col0DELETED"),
    Stage: choices("Col0GHOST"),
    Reviewer: people("U0GONE"),
  },
  [sheetTaskId(4)]: { Status: choices("blocked") },
  [sheetTaskId(5)]: {
    Status: choices("legal"),
    Labels: choices(),
    Creator: people("U0GONE"),
  },
};

export const SCHEMA_TASKS: readonly Task[] = tasksOf(ROWS).map((task) => ({
  ...task,
  values: { ...task.values, ...EXTRA_VALUES[task.id] },
}));
