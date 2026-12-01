import type { TaskField } from "@avazal/schema/tasks/tasks";

export const STATUS_PICKER_FIELD: TaskField = {
  id: "Status",
  name: "Status",
  role: "status",
  editable: true,
  system: false,
  origin: "source",
  sync: null,
  type: {
    _tag: "Choice",
    variant: "status",
    multi: false,
    options: [
      { id: "backlog", label: "Backlog", group: "backlog", color: null },
      { id: "todo", label: "Todo", group: "todo", color: null },
      { id: "doing", label: "In progress", group: "doing", color: null },
      { id: "done", label: "Done", group: "done", color: null },
      { id: "canceled", label: "Canceled", group: "canceled", color: null },
    ],
  },
};
