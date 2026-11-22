import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskSource,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import { createContext, use } from "react";
import type { NameOf } from "@/tasks/filters/field-keys";
import type { ViewTab } from "@/tasks/views/list-views";
import type { ViewEdit } from "@/tasks/views/view-edits";

interface SlackViewSave {
  readonly changed: boolean;
  readonly discard: () => void;
  readonly saveAsNew: (name: string) => void;
  readonly saveToTab: (() => void) | null;
  readonly saving: boolean;
  readonly writable: boolean;
}

export interface CellRef {
  readonly fieldId: string;
  readonly itemId: ExternalId;
}

export interface TasksContextValue {
  readonly adding: Task["values"] | null;
  readonly cells: readonly TaskField[];
  readonly conversation: Conversation;
  readonly create: (values: Task["values"]) => Promise<Task>;
  readonly doneField: TaskField | undefined;
  readonly edit: (change: ViewEdit) => void;
  readonly editing: CellRef | null;
  readonly nameOf: NameOf;
  readonly open: (itemId: ExternalId) => void;
  readonly people: readonly Member[];
  readonly rows: readonly Task[];
  readonly save: (
    itemId: ExternalId,
    fieldId: string,
    value: FieldValue
  ) => void;
  readonly selected: ExternalId | null;
  readonly setAdding: (prefill: Task["values"] | null) => void;
  readonly setEditing: (cell: CellRef | null) => void;
  readonly slackView: SlackViewSave;
  readonly source: TaskSource;
  readonly tab: ViewTab;
  readonly today: string;
  readonly toggleDone: (task: Task) => void;
  readonly view: TaskView;
}

export const TasksContext = createContext<TasksContextValue | null>(null);

export const useTasks = () => {
  const value = use(TasksContext);
  if (value === null) {
    throw new Error("useTasks needs a TasksContext provider");
  }
  return value;
};
