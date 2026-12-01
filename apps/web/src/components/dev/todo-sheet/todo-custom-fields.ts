import type { Task } from "@avazal/schema/tasks/tasks";
import { fixtureTodoField } from "@/components/dev/chat/backends/fixture-fields";
import { tasksOf } from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { ROWS } from "@/components/dev/todo-sheet/todo-sheet-items";

const ESTIMATE = fixtureTodoField("6f1c2a4e-1b7d-4c55-9a51-0d1f9e3a0b11", {
  name: "Estimate",
  kind: "number",
  multi: false,
  options: [],
  showIn: "all",
});

const CUSTOMER = fixtureTodoField(
  "8a2d3b5f-2c8e-4d66-8b62-1e2a0f4b1c22",
  {
    name: "Customer",
    kind: "text",
    multi: false,
    options: [],
    showIn: "all",
  },
  false
);

export const CUSTOM_FIELDS = [ESTIMATE, CUSTOMER];

const ESTIMATES: Readonly<Record<string, number>> = {
  Rec001: 3,
  Rec003: 5,
  Rec004: 1,
};

export const CUSTOM_FIELD_TASKS: readonly Task[] = tasksOf(ROWS).map((task) => {
  const estimate = ESTIMATES[task.id];
  return estimate === undefined
    ? task
    : {
        ...task,
        values: {
          ...task.values,
          [ESTIMATE.id]: { _tag: "Number", value: estimate },
        },
      };
});
