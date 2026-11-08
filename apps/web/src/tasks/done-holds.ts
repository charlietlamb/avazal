import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { isTaskDone } from "@/tasks/task-done";

export type TaskSection = "open" | "done";

export interface DoneHold {
  readonly section: TaskSection;
  readonly updatedAt: number;
}

export type DoneHolds = ReadonlyMap<ExternalId, DoneHold>;

const timeOf = (task: Task) => task.updatedAt?.getTime() ?? 0;

export const sectionOf = (
  task: Task,
  doneField: TaskField | undefined,
  holds: DoneHolds
): TaskSection =>
  holds.get(task.id)?.section ??
  (isTaskDone(task, doneField) ? "done" : "open");

export const updatedRank = (task: Task, holds: DoneHolds) =>
  holds.get(task.id)?.updatedAt ?? timeOf(task);

export const holdOf = (
  task: Task,
  doneField: TaskField | undefined,
  holds: DoneHolds
): DoneHold => ({
  section: sectionOf(task, doneField, holds),
  updatedAt: updatedRank(task, holds),
});
