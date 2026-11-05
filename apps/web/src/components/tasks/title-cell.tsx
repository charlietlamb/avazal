import { EMPTY_VALUE, type Task, type TaskField } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { FieldView } from "@/components/tasks/field-view";
import { PencilGlyph } from "@/components/tasks/sheet-icons";
import { TaskCheck } from "@/components/tasks/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { TitleEditor } from "@/components/tasks/title-editor";
import { isTaskDone } from "@/tasks/task-done";

const TITLE_TEXT = "min-w-0 flex-1 truncate text-left text-label leading-4.5";

export function TitleCell({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, editing, open, save, setEditing, today } = useTasks();
  const done = isTaskDone(task, doneField);
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const renaming = editing?.itemId === task.id && editing.fieldId === field.id;
  const rename = () => setEditing({ itemId: task.id, fieldId: field.id });
  const withCheck = doneField !== undefined;
  return (
    <span
      className="relative flex h-full min-w-0 flex-1 items-center gap-2.5 pr-2 pl-6"
      data-design="todo-title"
    >
      {withCheck ? <TaskCheck done={done} task={task} /> : null}
      <button
        className={cn(
          TITLE_TEXT,
          "flex h-full items-center outline-none focus-visible:underline",
          renaming && "opacity-0"
        )}
        onClick={() => open(task.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && field.editable) {
            event.preventDefault();
            rename();
          }
        }}
        type="button"
      >
        {value._tag === "Empty" ? (
          <span className="truncate text-ink-subtle">Untitled</span>
        ) : (
          <FieldView
            context={{ done, faint: done, place: "sheet", today }}
            field={field}
            value={value}
          />
        )}
      </button>
      {field.editable && !renaming ? (
        <button
          aria-label="Rename"
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm bg-chip text-icon opacity-0 outline-none focus-visible:opacity-100 group-hover/row:opacity-100"
          data-design="todo-rename"
          onClick={rename}
          type="button"
        >
          <PencilGlyph />
        </button>
      ) : null}
      {renaming ? (
        <TitleEditor
          className={withCheck ? "left-10" : "left-4"}
          onCancel={() => setEditing(null)}
          onSave={(next) => {
            save(task.id, field.id, next);
            setEditing(null);
          }}
          place="row"
          value={value}
        />
      ) : null}
    </span>
  );
}
