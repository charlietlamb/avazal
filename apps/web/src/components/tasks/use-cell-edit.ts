import { EMPTY_VALUE, type Task, type TaskField } from "@avazal/schema/tasks";
import type { CellExit } from "@/components/tasks/cell-input";
import { useTasks } from "@/components/tasks/tasks-context";
import { focusCell } from "@/tasks/cell-focus";
import { editableText } from "@/tasks/editable-text";
import {
  type InputKind,
  isInputKind,
  parseValueInput,
  sameValue,
} from "@/tasks/value-input";

export function useCellEdit(task: Task, field: TaskField) {
  const { cells, editing, nameOf, save, setEditing, today } = useTasks();
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const initial = editableText(value, nameOf);
  const active = editing?.itemId === task.id && editing.fieldId === field.id;
  const stay = () => {
    setEditing(null);
    focusCell(task.id, field.id);
  };
  const step = (delta: number) => {
    const next = cells[cells.findIndex((cell) => cell.id === field.id) + delta];
    if (next === undefined) {
      stay();
      return;
    }
    const text = next.editable && isInputKind(next.type._tag);
    setEditing(text ? { itemId: task.id, fieldId: next.id } : null);
    focusCell(task.id, next.id);
  };
  const commit =
    (kind: InputKind) =>
    (exit: CellExit, raw: string): boolean => {
      if (exit === "cancel") {
        stay();
        return true;
      }
      const next = parseValueInput(kind, raw, Number(today.slice(0, 4)));
      if (next === null) {
        return false;
      }
      if (raw.trim() !== initial.trim() && !sameValue(value, next)) {
        save(task.id, field.id, next);
      }
      if (exit === "save") {
        stay();
      } else {
        step(exit === "next" ? 1 : -1);
      }
      return true;
    };
  return {
    active,
    commit,
    initial,
    start: () => setEditing({ itemId: task.id, fieldId: field.id }),
    value,
  };
}
