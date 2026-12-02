import {
  DEFAULT_TASK_VIEW,
  type ListView,
  type Task,
  type TaskField,
  type TaskView,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import {
  AGENT_FIELD,
  AGENT_FIELD_TASKS,
} from "@/components/dev/todo-sheet/todo-agent-field";
import {
  CUSTOM_FIELD_TASKS,
  CUSTOM_FIELDS,
  SLACK_FIELD_TASKS,
  SLACK_FIELDS,
} from "@/components/dev/todo-sheet/todo-custom-fields";
import { CELL_CASES } from "@/components/dev/todo-sheet/todo-sheet-cells";
import {
  type SheetItem,
  tasksOf,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import {
  GROUPED,
  MANY,
  ROWS,
} from "@/components/dev/todo-sheet/todo-sheet-items";
import {
  SCHEMA_FIELDS,
  SCHEMA_TASKS,
} from "@/components/dev/todo-sheet/todo-sheet-schemas";
import { STATUS_PICKER_FIELD } from "@/components/dev/todo-sheet/todo-status-field";
import { groupByLevel } from "@/tasks/agents/agent-group";
import { DUE_WINDOWS } from "@/tasks/views/due-windows";
import { markEdited } from "@/tasks/views/list-views";
import type { TodoLayout } from "@/tasks/views/todo-layout";

type SceneFailure = "none" | "load" | "access" | "save";

export interface TodoSheetScene {
  readonly comments: "native" | "link" | "pending";
  readonly failure: SceneFailure;
  readonly fields?: readonly TaskField[];
  readonly layout: TodoLayout;
  readonly loading: boolean;
  readonly progressEditable?: boolean;
  readonly readOnly: boolean;
  readonly slackWrites: boolean;
  readonly tab: string | null;
  readonly tasks: readonly Task[];
  readonly view: TaskView;
  readonly views: readonly ListView[];
  readonly width: number;
}

const WIDE = 1176;
const NARROW = 760;
const FULL = 1400;
const DESKTOP_PANEL = 1194;
const AGENT_HIDDEN = ["Message", "Context", "Due", "Priority"];

const BASE: TodoSheetScene = {
  comments: "native",
  failure: "none",
  loading: false,
  readOnly: false,
  slackWrites: false,
  tab: null,
  tasks: tasksOf(ROWS),
  view: DEFAULT_TASK_VIEW,
  views: [],
  width: WIDE,
  layout: "table",
};

const scene = (patch: Partial<TodoSheetScene>): TodoSheetScene => ({
  ...BASE,
  ...patch,
});

const edited = (patch: Partial<TaskView>) =>
  markEdited({ ...DEFAULT_TASK_VIEW, ...patch });

const withRows = (change: (item: SheetItem) => SheetItem) =>
  tasksOf(ROWS.map(change));

const customView = (
  id: string,
  name: string,
  filters: ListView["filters"]
): ListView => ({
  id,
  name,
  kind: "table",
  preset: null,
  columns: [],
  filters,
  sorts: [],
  groupBy: null,
  showCompleted: false,
});

const CUSTOM_VIEWS: readonly ListView[] = [
  customView("View0MINE", "Assigned to me", [
    { fieldId: "Assignee", op: { _tag: "Is", values: [VIEWER] } },
  ]),
  customView("View0WEEK", "This week", [
    { fieldId: "Due", op: { _tag: "Before", date: "2026-11-10" } },
  ]),
];

const emptied = (id: number) => (item: SheetItem) =>
  item.id === id ? { id, title: "" } : item;

const PROGRESS_TASKS = tasksOf(ROWS.slice(0, 6)).map((task): Task => {
  switch (task.id) {
    case "Rec001":
      return { ...task, progress: "in_progress" };
    case "Rec002":
    case "Rec004":
      return { ...task, progress: "blocked" };
    case "Rec006":
      return { ...task, progress: "blocked", archived: true };
    default:
      return task;
  }
});

const PROGRESS_SCENE = {
  progressEditable: true,
  tab: "@all",
  tasks: PROGRESS_TASKS,
} satisfies Partial<TodoSheetScene>;

const SCENES = {
  "01-views-open": scene({}),
  "02-views-all-items-done-in-place": scene({ tab: "@all" }),
  "03-views-completed": scene({ tab: "@completed" }),
  "04-views-custom-slack-view": scene({
    tab: "View0WEEK",
    views: CUSTOM_VIEWS,
  }),
  "05-views-item-open": scene({}),
  "06-data-loading": scene({ loading: true }),
  "07-data-empty-list": scene({ tasks: [] }),
  "08-data-all-done": scene({
    tasks: withRows((item) => ({ ...item, done: true })),
  }),
  "09-data-no-match": scene({
    tasks: withRows((item) =>
      item.pri === "high" ? { ...item, pri: "medium" } : item
    ),
    view: edited({
      filters: [{ fieldId: "Priority", op: { _tag: "Is", values: ["high"] } }],
    }),
  }),
  "10-data-couldn-t-load": scene({ failure: "load" }),
  "11-data-no-access": scene({ failure: "access" }),
  "12-data-long-list-scrolled": scene({ tasks: tasksOf(MANY) }),
  "13-data-narrow-window": scene({ width: NARROW }),
  "14-tools-search": scene({}),
  "15-tools-filter-applied": scene({
    view: edited({
      filters: [
        { fieldId: "Priority", op: { _tag: "Is", values: ["high"] } },
        { fieldId: "Assignee", op: { _tag: "Is", values: ["U0CHARLIE"] } },
      ],
    }),
  }),
  "16-tools-add-filter-menu": scene({}),
  "17-tools-sorted-by-due-date": scene({
    view: edited({ sorts: [{ fieldId: "Due", direction: "asc" }] }),
  }),
  "grouped-by-assignee": scene({
    tasks: tasksOf(GROUPED),
    view: edited({ groupBy: "Assignee" }),
  }),
  "18-tools-grouped-by-priority": scene({
    view: edited({ groupBy: "Priority" }),
  }),
  "19-tools-column-menu": scene({}),
  "20-tools-hidden-fields": scene({ width: NARROW }),
  "21-editing-rename": scene({}),
  "22-editing-rename-a-long-title": scene({}),
  "23-editing-rename-cleared": scene({}),
  "24-editing-context": scene({}),
  "25-editing-assignee-picker": scene({}),
  "26-editing-due-date-picker": scene({}),
  "27-editing-priority-picker": scene({}),
  "28-editing-add-a-message-link": scene({}),
  "29-editing-link-not-valid": scene({}),
  "30-editing-new-item": scene({}),
  "31-editing-keyboard-focus": scene({}),
  "32-editing-save-failed": scene({ failure: "save" }),
  "33-editing-read-only-list": scene({ readOnly: true }),
  "34-done-just-completed": scene({}),
  "35-done-reopened": scene({ tab: "@completed" }),
  "36-done-done-row-menu": scene({ tab: "@all" }),
  "37-links-row-menu": scene({}),
  "38-links-row-menu-no-message": scene({}),
  "39-links-link-copied": scene({}),
  "40-links-message-hover": scene({}),
  "41-links-several-messages": scene({
    tasks: withRows((item) =>
      item.id === 6
        ? { ...item, msg: ["C0TEAM", "C0BILLING", "C0INCIDENTS"] }
        : item
    ),
  }),
  "42-links-message-not-available": scene({
    tasks: withRows((item) =>
      item.id === 1 ? { ...item, msg: [null] } : item
    ),
  }),
  "43-pane-done-item": scene({ tab: "@completed" }),
  "44-pane-empty-item": scene({ tasks: withRows(emptied(3)) }),
  "45-pane-rename-in-the-pane": scene({}),
  "46-pane-comments-loading": scene({ comments: "pending" }),
  "47-pane-comments-in-slack-only": scene({ comments: "link" }),
  "48-pane-pane-menu": scene({}),
  "merge-rule": scene({}),
  "49-views-save-to-slack": scene({
    slackWrites: true,
    tab: "View0MINE",
    views: CUSTOM_VIEWS,
    view: edited({
      filters: [{ fieldId: "Assignee", op: { _tag: "Is", values: [VIEWER] } }],
      sorts: [{ fieldId: "Due", direction: "asc" }],
    }),
  }),
  "49b-views-unsaved-sort": scene({
    slackWrites: true,
    tab: "View0MINE",
    views: CUSTOM_VIEWS,
    view: edited({
      filters: [],
      sorts: [{ fieldId: "Due", direction: "asc" }],
    }),
  }),
  "49c-views-unsaved-narrow": scene({
    slackWrites: true,
    tab: "View0MINE",
    views: CUSTOM_VIEWS,
    width: NARROW,
    view: edited({
      filters: [{ fieldId: "Assignee", op: { _tag: "Is", values: [VIEWER] } }],
      sorts: [{ fieldId: "Due", direction: "asc" }],
    }),
  }),
  "cell-values": scene({ tab: "@all", tasks: tasksOf(CELL_CASES) }),
  "list-open": scene({ layout: "list" }),
  "list-due-windows": scene({
    layout: "list",
    view: edited({ groupBy: DUE_WINDOWS }),
  }),
  "list-by-priority": scene({
    layout: "list",
    view: edited({ groupBy: "Priority" }),
  }),
  "board-by-priority": scene({
    layout: "board",
    view: edited({ groupBy: "Priority" }),
  }),
  "progress-list": scene({ ...PROGRESS_SCENE, layout: "list" }),
  "progress-board": scene({ ...PROGRESS_SCENE, layout: "board" }),
  "progress-read-only": scene({
    ...PROGRESS_SCENE,
    layout: "list",
    readOnly: true,
  }),
  "status-picker": scene({ fields: [STATUS_PICKER_FIELD] }),
  "custom-fields": scene({
    fields: CUSTOM_FIELDS,
    tasks: CUSTOM_FIELD_TASKS,
    view: edited({ hidden: ["Message", "Context"] }),
    views: CUSTOM_VIEWS,
    width: FULL,
  }),
  "slack-fields": scene({
    fields: SLACK_FIELDS,
    slackWrites: true,
    tasks: SLACK_FIELD_TASKS,
    view: edited({
      hidden: ["Message", "Context", "Priority", "Due", "Assignee"],
    }),
    views: CUSTOM_VIEWS,
    width: FULL,
  }),
  "slack-fields-browser": scene({
    fields: SLACK_FIELDS,
    tasks: SLACK_FIELD_TASKS,
    view: edited({
      hidden: ["Message", "Context", "Priority", "Due", "Assignee"],
    }),
    views: CUSTOM_VIEWS,
    width: FULL,
  }),
  "agent-field": scene({
    fields: [AGENT_FIELD],
    tasks: AGENT_FIELD_TASKS,
    view: edited({ hidden: AGENT_HIDDEN }),
    width: FULL,
  }),
  "agent-field-added": scene({
    fields: [AGENT_FIELD],
    tasks: AGENT_FIELD_TASKS,
    width: DESKTOP_PANEL,
  }),
  "agent-field-group": scene({
    fields: [AGENT_FIELD],
    tasks: AGENT_FIELD_TASKS,
    view: edited({
      groupBy: groupByLevel(AGENT_FIELD.id, "captain"),
      hidden: AGENT_HIDDEN,
    }),
    width: FULL,
  }),
  "agent-field-board": scene({
    fields: [AGENT_FIELD],
    layout: "board",
    tasks: AGENT_FIELD_TASKS,
    view: edited({ groupBy: groupByLevel(AGENT_FIELD.id, "state") }),
    width: FULL,
  }),
  "agent-field-list": scene({
    fields: [AGENT_FIELD],
    layout: "list",
    tasks: AGENT_FIELD_TASKS,
    view: edited({ groupBy: groupByLevel(AGENT_FIELD.id, "captain") }),
    width: FULL,
  }),
  "delete-single": scene({
    tasks: tasksOf(ROWS.filter((item) => item.id === 3)),
  }),
  "board-loading": scene({ layout: "board", loading: true }),
  "schema-variation": scene({ fields: SCHEMA_FIELDS, tasks: SCHEMA_TASKS }),
  "schema-variation-narrow": scene({
    fields: SCHEMA_FIELDS,
    tasks: SCHEMA_TASKS,
    width: NARROW,
  }),
  "schema-variation-read-only": scene({
    fields: SCHEMA_FIELDS,
    readOnly: true,
    tasks: SCHEMA_TASKS,
  }),
  "schema-variation-table": scene({
    fields: SCHEMA_FIELDS,
    tasks: SCHEMA_TASKS,
    view: edited({ hidden: ["Message", "Context", "Due"] }),
  }),
  "schema-variation-list": scene({
    fields: SCHEMA_FIELDS,
    layout: "list",
    tasks: SCHEMA_TASKS,
  }),
} satisfies Record<string, TodoSheetScene>;

export type TodoSheetBoard = keyof typeof SCENES;

export const isTodoSheetBoard = (value: unknown): value is TodoSheetBoard =>
  typeof value === "string" && Object.hasOwn(SCENES, value);

export const todoSheetScene = (board: TodoSheetBoard): TodoSheetScene =>
  SCENES[board];
