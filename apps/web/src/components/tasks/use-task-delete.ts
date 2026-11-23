import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task } from "@avazal/schema/tasks/tasks";
import { useState } from "react";

export interface TaskDeleteTarget {
  readonly nextId: ExternalId | undefined;
  readonly origin: HTMLElement | null;
  readonly scope: HTMLElement | null;
  readonly task: Task;
}

export function useTaskDelete({
  onDeleted,
  remove,
  rows,
}: {
  readonly onDeleted: (itemId: ExternalId) => void;
  readonly remove: (itemId: ExternalId) => Promise<void>;
  readonly rows: readonly Task[];
}) {
  const [target, setTarget] = useState<TaskDeleteTarget | null>(null);
  return {
    target,
    close: () => setTarget(null),
    confirm: async (itemId: ExternalId) => {
      await remove(itemId);
      onDeleted(itemId);
    },
    request: (task: Task) => {
      const origin =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const index = rows.findIndex((row) => row.id === task.id);
      setTarget({
        task,
        origin,
        scope:
          origin?.closest<HTMLElement>('[data-design="todo-sheet"]') ?? null,
        nextId: (rows[index + 1] ?? rows[index - 1])?.id,
      });
    },
  };
}

export const deletedTaskFocus = (target: TaskDeleteTarget) => {
  const scope = target.scope?.isConnected ? target.scope : document;
  const next = target.nextId;
  const row =
    next === undefined
      ? null
      : scope.querySelector<HTMLElement>(`[data-row="${CSS.escape(next)}"]`);
  return (
    row?.querySelector<HTMLElement>('[data-design="todo-title"] [data-cell]') ??
    (row?.matches("button") ? row : null) ??
    scope.querySelector<HTMLElement>('[data-design="todo-new-item"]') ??
    scope.querySelector<HTMLElement>('[data-design="todo-new-row"]')
  );
};
