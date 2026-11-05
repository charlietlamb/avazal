import {
  DEFAULT_TASK_VIEW,
  type Task,
  type TaskView,
} from "@avazal/schema/tasks";
import {
  doneTaskId,
  openTaskId,
  tasksOf,
} from "@/components/dev/todo-sheet-fixture";
import {
  DONE_ITEMS,
  MATRIX_DONE,
  MATRIX_ITEMS,
  OPEN_ITEMS,
} from "@/components/dev/todo-sheet-items";
import { COMPLETED_OPEN } from "@/tasks/completed-section";

const TODO_SHEET_BOARDS = [
  "t1",
  "t2",
  "t3",
  "t4",
  "t5",
  "t6",
  "t8",
  "t9",
  "t10",
  "t11",
  "t12",
  "t13-empty",
  "t13-loading",
  "t13-elsewhere",
] as const;

export type TodoSheetBoard = (typeof TODO_SHEET_BOARDS)[number];

export const isTodoSheetBoard = (value: unknown): value is TodoSheetBoard =>
  TODO_SHEET_BOARDS.some((board) => board === value);

export interface TodoSheetScene {
  readonly comments: "native" | "link" | "pending";
  readonly item: string | null;
  readonly loading: boolean;
  readonly tasks: readonly Task[];
  readonly view: TaskView;
}

const ALL = tasksOf(OPEN_ITEMS, DONE_ITEMS);

const scene = (patch: Partial<TodoSheetScene>): TodoSheetScene => ({
  comments: "native",
  item: null,
  loading: false,
  tasks: ALL,
  view: DEFAULT_TASK_VIEW,
  ...patch,
});

const SCENES: Readonly<Record<TodoSheetBoard, TodoSheetScene>> = {
  t1: scene({}),
  t2: scene({ item: openTaskId(1) }),
  t3: scene({}),
  t4: scene({
    view: {
      ...DEFAULT_TASK_VIEW,
      filters: [
        {
          fieldId: "Priority",
          op: { _tag: "Is", values: ["high", "medium"] },
        },
      ],
      groupBy: "Assignee",
      collapsed: ["U0OWEN6", COMPLETED_OPEN],
    },
  }),
  t5: scene({ loading: true }),
  t6: scene({ tasks: [] }),
  t8: scene({
    item: doneTaskId(1),
    view: { ...DEFAULT_TASK_VIEW, collapsed: [COMPLETED_OPEN] },
  }),
  t9: scene({}),
  t10: scene({ tasks: tasksOf([], DONE_ITEMS) }),
  t11: scene({
    view: {
      ...DEFAULT_TASK_VIEW,
      sorts: [{ fieldId: "Due", direction: "desc" }],
      groupBy: "Priority",
      collapsed: ["", COMPLETED_OPEN],
    },
  }),
  t12: scene({
    tasks: tasksOf(MATRIX_ITEMS, MATRIX_DONE),
    view: { ...DEFAULT_TASK_VIEW, collapsed: [COMPLETED_OPEN] },
  }),
  "t13-empty": scene({ item: openTaskId(OPEN_ITEMS.length - 1) }),
  "t13-loading": scene({ comments: "pending", item: openTaskId(0) }),
  "t13-elsewhere": scene({ comments: "link", item: openTaskId(0) }),
};

export const todoSheetScene = (board: TodoSheetBoard) => SCENES[board];
