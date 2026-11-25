import {
  isBlankRichText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import {
  EMPTY_VALUE,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { use } from "react";
import type { CellExit } from "@/components/tasks/cells/editors/cell-input";
import {
  useTasks,
  useTasksLatest,
  useTasksSelect,
} from "@/components/tasks/tasks-context";
import { focusCell } from "@/tasks/cells/cell-focus";
import { editableText, isEdited } from "@/tasks/cells/editable-text";
import { TableScopeContext } from "@/tasks/cells/table-scope";
import {
  type InputKind,
  isInputKind,
  parseValueInput,
  sameValue,
} from "@/tasks/cells/value-input";

export function useCellEdit(task: Task, field: TaskField) {
  const { save, setEditing, today } = useTasks("save", "setEditing", "today");
  const latest = useTasksLatest();
  const table = use(TableScopeContext);
  const active = useTasksSelect(
    ({ editing }) => editing?.itemId === task.id && editing.fieldId === field.id
  );
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const initial = active ? editableText(value, latest().nameOf) : "";
  const stay = () => {
    setEditing(null);
    focusCell(task.id, field.id, table?.current ?? undefined);
  };
  const step = (delta: number) => {
    const { cells } = latest();
    const next = cells[cells.findIndex((cell) => cell.id === field.id) + delta];
    if (next === undefined) {
      stay();
      return;
    }
    const text = next.editable && isInputKind(next.type._tag);
    setEditing(text ? { itemId: task.id, fieldId: next.id } : null);
    focusCell(task.id, next.id, table?.current ?? undefined);
  };
  const leave = (exit: CellExit) => {
    if (exit === "blur") {
      setEditing(null);
    } else if (exit === "save" || exit === "cancel") {
      stay();
    } else {
      step(exit === "next" ? 1 : -1);
    }
  };
  const commit =
    (kind: InputKind) =>
    (exit: CellExit, raw: string): boolean => {
      const next =
        exit === "cancel"
          ? value
          : parseValueInput(kind, raw, Number(today.slice(0, 4)));
      if (next === null && exit !== "blur") {
        return false;
      }
      if (next !== null && isEdited({ initial, next, raw, value })) {
        save(task.id, field.id, next);
      }
      leave(exit);
      return true;
    };
  const commitRich = (exit: CellExit, content: RichText | null) => {
    const next =
      content === null || isBlankRichText(content)
        ? EMPTY_VALUE
        : { _tag: "Text" as const, rich: content };
    if (exit !== "cancel" && content !== null && !sameValue(value, next)) {
      save(task.id, field.id, next);
    }
    leave(exit);
  };
  return {
    active,
    commit,
    commitRich,
    initial,
    start: () => setEditing({ itemId: task.id, fieldId: field.id }),
    value,
  };
}
