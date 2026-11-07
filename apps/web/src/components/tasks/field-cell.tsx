import type {
  FieldKind,
  FieldValue,
  Task,
  TaskField,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType } from "react";
import { CellInput } from "@/components/tasks/cell-input";
import { type CellLook, EDITING } from "@/components/tasks/cell-look";
import { CheckboxEditor } from "@/components/tasks/checkbox-editor";
import { ChoiceEditor } from "@/components/tasks/choice-editor";
import { DateEditor } from "@/components/tasks/date-editor";
import type { EditorProps } from "@/components/tasks/editor-props";
import { FieldView } from "@/components/tasks/field-view";
import { MessageCell } from "@/components/tasks/message-cell";
import { PersonEditor } from "@/components/tasks/person-editor";
import { useTasks } from "@/components/tasks/tasks-context";
import { useCellEdit } from "@/components/tasks/use-cell-edit";
import { cellKey } from "@/tasks/cell-focus";
import { isTaskDone } from "@/tasks/task-done";
import { isInputKind } from "@/tasks/value-input";

const HINTS: Partial<Record<FieldKind, string>> = {
  Person: "Assign",
  Date: "Set date",
  Ref: "Add link",
};

const EDITORS: Partial<Record<FieldKind, ComponentType<EditorProps>>> = {
  Choice: ChoiceEditor,
  Person: PersonEditor,
  Checkbox: CheckboxEditor,
  Date: DateEditor,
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
  const { doneField, save, today } = useTasks();
  const { active, commit, initial, start, value } = useCellEdit(task, field);
  const empty = blank(value, field);
  const hint = (
    <span className={look.hint}>{HINTS[field.type._tag] ?? "Add"}</span>
  );
  const view = empty ? (
    hint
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
  const cell = cellKey(task.id, field.id);
  if (kind === "Ref") {
    return (
      <MessageCell design={design} field={field} look={look} task={task} />
    );
  }
  if (!field.editable) {
    return (
      <span
        className={look.lane}
        data-cell={cell}
        data-design={design}
        tabIndex={-1}
      >
        {empty ? null : view}
      </span>
    );
  }
  const Editor = EDITORS[kind];
  if (Editor !== undefined) {
    return (
      <Editor
        cell={cell}
        design={design}
        field={field}
        lane={look.lane}
        save={(next) => save(task.id, field.id, next)}
        value={value}
        view={view}
      />
    );
  }
  if (!isInputKind(kind)) {
    return (
      <span
        className={look.lane}
        data-cell={cell}
        data-design={design}
        tabIndex={-1}
      >
        {view}
      </span>
    );
  }
  if (active && look.place === "pane") {
    return (
      <span className={cn(look.lane, "items-start")} data-design={design}>
        <CellInput
          className="text-ink-body leading-5"
          initial={initial}
          label={field.name}
          onExit={commit(kind)}
          wrap
        />
      </span>
    );
  }
  if (active) {
    return (
      <span className={cn(look.lane, EDITING)} data-design={design}>
        <CellInput initial={initial} label={field.name} onExit={commit(kind)} />
      </span>
    );
  }
  return (
    <button
      className={look.lane}
      data-cell={cell}
      data-design={design}
      onClick={start}
      type="button"
    >
      {view}
    </button>
  );
}
