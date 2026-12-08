import type { Task } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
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

const SUMMARY = fixtureTodoField("9b3e4c60-3d9f-4e77-9c73-2f3b1a5c2d33", {
  name: "Summary",
  kind: "text",
  multi: false,
  options: [],
  showIn: "all",
});

const slackText = (id: string, name: string, manageable: boolean) => ({
  id: TaskFieldId.make(id),
  name,
  type: { _tag: "Text" } as const,
  role: null,
  editable: true,
  system: false,
  origin: "source" as const,
  sync: null,
  manageable,
});

const NOTES = slackText("Col0NOTES", "Notes", true);
const RISK = slackText("Col0RISK", "Risk", false);

export const SLACK_FIELDS = [ESTIMATE, SUMMARY, NOTES, RISK];

const note = (value: string) => ({
  _tag: "Text" as const,
  rich: {
    blocks: [
      {
        _tag: "Section" as const,
        inlines: [{ _tag: "Text" as const, text: value }],
      },
    ],
  },
});

const SLACK_VALUES: Readonly<Record<string, readonly [string, string]>> = {
  Rec001: ["Retry budget doubled", "Blocks the refund flow"],
  Rec002: ["Patch is in review", "Customer facing"],
  Rec003: ["Waiting on infra", "Low"],
  Rec004: ["Owen pairing", "Needs a rollback plan"],
};

export const SLACK_FIELD_TASKS: readonly Task[] = CUSTOM_FIELD_TASKS.map(
  (task) => {
    const values = SLACK_VALUES[task.id];
    return values === undefined
      ? task
      : {
          ...task,
          values: {
            ...task.values,
            [SUMMARY.id]: note(values[0]),
            [NOTES.id]: note(values[1]),
          },
        };
  }
);
