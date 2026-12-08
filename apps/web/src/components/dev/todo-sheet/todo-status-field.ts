import type { TaskField } from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";

export const STATUS_PICKER_FIELD: TaskField = {
  id: TaskFieldId.make("Status"),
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
      {
        id: ChoiceOptionId.make("backlog"),
        label: "Backlog",
        group: "backlog",
        color: null,
      },
      {
        id: ChoiceOptionId.make("todo"),
        label: "Todo",
        group: "todo",
        color: null,
      },
      {
        id: ChoiceOptionId.make("doing"),
        label: "In progress",
        group: "doing",
        color: null,
      },
      {
        id: ChoiceOptionId.make("done"),
        label: "Done",
        group: "done",
        color: null,
      },
      {
        id: ChoiceOptionId.make("canceled"),
        label: "Canceled",
        group: "canceled",
        color: null,
      },
    ],
  },
};
