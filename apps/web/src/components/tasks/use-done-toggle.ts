import type { ExternalId } from "@avazal/schema/chat/ids";
import type { FieldValue, Task, TaskField } from "@avazal/schema/tasks/tasks";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { ACTION_MS } from "@avazal/ui/lib/notifications/toast-durations";
import { useRef, useState } from "react";
import { type DoneHolds, holdOf } from "@/tasks/done-holds";
import { isTaskDone } from "@/tasks/task-done";

const NO_HOLDS: DoneHolds = new Map();

const TOAST_ID = "tasks:done";

export function useDoneToggle({
  doneField,
  save,
}: {
  readonly doneField: TaskField | undefined;
  readonly save: (
    itemId: ExternalId,
    fieldId: string,
    value: FieldValue
  ) => void;
}) {
  const [holds, setHolds] = useState<DoneHolds>(NO_HOLDS);
  const release = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggle = (task: Task) => {
    if (doneField === undefined || !doneField.editable) {
      return;
    }
    const done = !isTaskDone(task, doneField);
    const set = (checked: boolean) =>
      save(task.id, doneField.id, { _tag: "Checkbox", checked });
    setHolds((current) =>
      current.has(task.id)
        ? current
        : new Map(current).set(task.id, holdOf(task, doneField, current))
    );
    set(done);
    if (release.current !== null) {
      clearTimeout(release.current);
    }
    release.current = setTimeout(() => setHolds(NO_HOLDS), ACTION_MS);
    toast.success({
      action: { label: "Undo", run: () => set(!done), shortcut: "undo" },
      id: `${TOAST_ID}:${task.id}`,
      title: done ? "Moved to Completed" : "Back in Todo",
    });
  };

  return { holds, toggle };
}
