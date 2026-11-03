import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks";
import type { ComponentType } from "react";
import { CheckboxEditor } from "@/components/tasks/checkbox-editor";
import { ChoiceEditor } from "@/components/tasks/choice-editor";
import type { EditorProps } from "@/components/tasks/editor-props";
import { FieldView } from "@/components/tasks/field-view";
import { InlineEditor } from "@/components/tasks/inline-editor";
import { PersonEditor } from "@/components/tasks/person-editor";
import { CELL_BUTTON } from "@/components/tasks/picker-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { isTaskDone } from "@/tasks/task-done";
import { isInputKind } from "@/tasks/value-input";

const HINTS: Partial<Record<FieldKind, string>> = {
  Person: "Assign",
  Date: "Set date",
};

const EDITORS: Partial<Record<FieldKind, ComponentType<EditorProps>>> = {
  Choice: ChoiceEditor,
  Person: PersonEditor,
  Checkbox: CheckboxEditor,
};

const STATIC = "flex h-full min-w-0 items-center px-3";

const blank = (value: FieldValue, field: TaskField) =>
  value._tag === "Empty" && field.type._tag !== "Checkbox";

export function FieldCell({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, editing, save, setEditing, today } = useTasks();
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const empty = blank(value, field);
  const untitled = empty && field.role === "title";
  const hint = untitled ? (
    <span className="text-ink-subtle text-label">Untitled</span>
  ) : (
    <span className="text-ink-ghost text-xs opacity-0 transition-opacity group-hover/cell:opacity-100">
      {HINTS[field.type._tag] ?? "Add"}
    </span>
  );
  const view = empty ? (
    hint
  ) : (
    <FieldView
      context={{ done: isTaskDone(task, doneField), today }}
      field={field}
      value={value}
    />
  );
  const kind = field.type._tag;
  const Editor = EDITORS[kind];
  const onSave = (next: FieldValue) => save(task.id, field.id, next);

  if (!field.editable) {
    return <span className={STATIC}>{empty ? null : view}</span>;
  }
  if (Editor !== undefined) {
    return <Editor field={field} save={onSave} value={value} view={view} />;
  }
  if (!isInputKind(kind)) {
    return <span className={STATIC}>{view}</span>;
  }
  if (editing?.itemId === task.id && editing.fieldId === field.id) {
    return (
      <InlineEditor
        kind={kind}
        onCancel={() => setEditing(null)}
        onSave={(next) => {
          onSave(next);
          setEditing(null);
        }}
        value={value}
        year={Number(today.slice(0, 4))}
      />
    );
  }
  return (
    <button
      className={CELL_BUTTON}
      onClick={() => setEditing({ itemId: task.id, fieldId: field.id })}
      type="button"
    >
      {view}
    </button>
  );
}
