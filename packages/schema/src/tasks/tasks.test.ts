import { expect, test } from "bun:test";
import {
  type ChoiceOption,
  ChoiceOptionId,
  startedUpdate,
  type Task,
  type TaskField,
  TaskFieldId,
  type TaskValueUpdate,
} from "./tasks";

const option = (id: string, group: ChoiceOption["group"]): ChoiceOption => ({
  id: ChoiceOptionId.make(id),
  label: id,
  color: null,
  group,
});

const status = (editable = true): TaskField => ({
  id: TaskFieldId.make("Status"),
  name: "Status",
  role: "status",
  editable,
  system: false,
  origin: "source",
  sync: null,
  type: {
    _tag: "Choice",
    variant: "status",
    multi: false,
    options: [
      option("backlog", "backlog"),
      option("todo", "todo"),
      option("doing", "doing"),
      option("blocked", null),
      option("done", "done"),
      option("canceled", "canceled"),
    ],
  },
});

const chosen = (...ids: string[]): Pick<Task, "values"> => ({
  values: ids.length === 0 ? {} : { Status: { _tag: "Choices", ids } },
});

const DOING: TaskValueUpdate = {
  fieldId: "Status",
  value: { _tag: "Choices", ids: ["doing"] },
};

test("moves an unstarted Todo to the list's In progress option", () => {
  expect(startedUpdate([status()], chosen())).toEqual(DOING);
  expect(startedUpdate([status()], chosen("backlog"))).toEqual(DOING);
  expect(startedUpdate([status()], chosen("todo"))).toEqual(DOING);
});

test("never moves a Todo back or away from a status someone chose", () => {
  for (const id of ["doing", "blocked", "done", "canceled"]) {
    expect(startedUpdate([status()], chosen(id))).toBeUndefined();
  }
});

test("leaves lists without a writable In progress status alone", () => {
  expect(startedUpdate([], chosen())).toBeUndefined();
  expect(startedUpdate([status(false)], chosen("todo"))).toBeUndefined();
  const field = status();
  const withoutDoing: TaskField =
    field.type._tag === "Choice"
      ? {
          ...field,
          type: {
            ...field.type,
            options: field.type.options.filter(
              ({ group }) => group !== "doing"
            ),
          },
        }
      : field;
  expect(startedUpdate([withoutDoing], chosen("todo"))).toBeUndefined();
});
