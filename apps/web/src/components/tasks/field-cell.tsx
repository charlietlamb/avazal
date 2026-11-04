import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks";
import type { ComponentType } from "react";
import type { CellLook } from "@/components/tasks/cell-look";
import { CheckboxEditor } from "@/components/tasks/checkbox-editor";
import { ChoiceEditor } from "@/components/tasks/choice-editor";
import type { EditorProps } from "@/components/tasks/editor-props";
import { FieldView } from "@/components/tasks/field-view";
import { InlineEditor } from "@/components/tasks/inline-editor";
import { PersonEditor } from "@/components/tasks/person-editor";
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

const blank = (value: FieldValue, field: TaskField) =>
  value._tag === "Empty" && field.type._tag !== "Checkbox";

export function FieldCell({
  design,
  field,
  look,
  task,
}: {
  readonly design?: string;
  readonly field: TaskField;
  readonly look: CellLook;
  readonly task: Task;
}) {
  const { doneField, editing, save, setEditing, today } = useTasks();
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const empty = blank(value, field);
  const view = empty ? (
    <span className={look.hint}>{HINTS[field.type._tag] ?? "Add"}</span>
  ) : (
    <FieldView
      context={{
        done: isTaskDone(task, doneField),
        faint: look.faint,
        place: look.place,
        today,
      }}
      field={field}
      value={value}
    />
  );
  const kind = field.type._tag;
  const Editor = EDITORS[kind];
  const onSave = (next: FieldValue) => save(task.id, field.id, next);

  if (!field.editable) {
    return (
      <span className={look.lane} data-design={design}>
        {empty ? null : view}
      </span>
    );
  }
  if (Editor !== undefined) {
    return (
      <Editor
        design={design}
        field={field}
        lane={look.lane}
        save={onSave}
        value={value}
        view={view}
      />
    );
  }
  if (!isInputKind(kind)) {
    return (
      <span className={look.lane} data-design={design}>
        {view}
      </span>
    );
  }
  if (editing?.itemId === task.id && editing.fieldId === field.id) {
    return (
      <InlineEditor
        design={design}
        kind={kind}
        lane={look.lane}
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
      className={look.lane}
      data-design={design}
      onClick={() => setEditing({ itemId: task.id, fieldId: field.id })}
      type="button"
    >
      {view}
    </button>
  );
}
