import type { Task, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import type { TodoActivityEntry } from "@avazal/schema/tasks/todo-activity";
import { isTodoFieldId } from "@avazal/schema/tasks/todo-fields";

const FIXTURE_ACTOR = { name: "Charlie Lamb", image: null };

export const fixtureActivity = () => {
  const entries = new Map<string, readonly TodoActivityEntry[]>();
  return {
    read: (itemId: string) => ({
      entries: entries.get(itemId) ?? [],
      nextCursor: null,
    }),
    record: (current: Task, update: TaskValueUpdate) => {
      const before = current.values[update.fieldId];
      if (!isTodoFieldId(update.fieldId) || update.value._tag === "Agent") {
        return;
      }
      entries.set(current.id, [
        {
          id: crypto.randomUUID(),
          at: new Date(),
          actor: FIXTURE_ACTOR,
          fieldId: update.fieldId,
          before:
            before === undefined || before._tag === "Agent"
              ? { _tag: "Empty" }
              : before,
          after: update.value,
        },
        ...(entries.get(current.id) ?? []),
      ]);
    },
  };
};
