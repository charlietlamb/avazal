import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { CellInput } from "@/components/tasks/cell-input";
import { FieldView } from "@/components/tasks/field-view";
import {
  CommentGlyph,
  PencilGlyph,
  TitleLinkGlyph,
} from "@/components/tasks/sheet-icons";
import { TaskCheck } from "@/components/tasks/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { useCellEdit } from "@/components/tasks/use-cell-edit";
import { cellKey } from "@/tasks/cell-focus";
import { withoutProtocol } from "@/tasks/long-ids";
import { isTaskDone } from "@/tasks/task-done";

const onlyLink = (value: FieldValue): string | null => {
  const [block, ...others] = value._tag === "Text" ? value.rich.blocks : [];
  const [inline, ...rest] = block?._tag === "Section" ? block.inlines : [];
  return others.length === 0 && rest.length === 0 && inline?._tag === "Link"
    ? (inline.text ?? withoutProtocol(inline.url))
    : null;
};

function TitleText({
  done,
  field,
  task,
}: {
  readonly done: boolean;
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { today } = useTasks();
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const link = onlyLink(value);
  if (value._tag === "Empty") {
    return <span className="truncate text-ink-subtle">Untitled</span>;
  }
  if (link === null) {
    return (
      <FieldView
        context={{ done, faint: done, place: "sheet", today }}
        field={field}
        value={value}
      />
    );
  }
  return (
    <>
      <TitleLinkGlyph className="shrink-0 text-ink-faint" />
      <span
        className={cn(
          "truncate",
          done ? "text-ink-faint" : "text-ink-secondary"
        )}
      >
        {link}
      </span>
    </>
  );
}

function TitleTail({
  editable,
  onRename,
  task,
}: {
  readonly editable: boolean;
  readonly onRename: () => void;
  readonly task: Task;
}) {
  const count = task.comments ?? 0;
  return (
    <span className="relative flex shrink-0 items-center justify-end">
      {count > 0 ? (
        <span
          className={cn(
            "flex items-center gap-0.75 text-ink-faint",
            editable && "group-hover/row:invisible"
          )}
          data-design="todo-comments"
        >
          <CommentGlyph />
          <span className="text-ink-muted text-xs tabular-nums leading-4">
            {count}
          </span>
        </span>
      ) : null}
      {editable ? (
        <button
          aria-label="Rename"
          className={cn(
            "invisible flex size-6 items-center justify-center rounded-item bg-chip text-ink-muted outline-none focus-visible:visible group-hover/row:visible",
            count > 0 && "absolute right-0"
          )}
          data-design="todo-rename"
          onClick={onRename}
          tabIndex={-1}
          type="button"
        >
          <PencilGlyph />
        </button>
      ) : null}
    </span>
  );
}

export function TitleCell({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, open } = useTasks();
  const { active, commit, initial, start } = useCellEdit(task, field);
  const done = isTaskDone(task, doneField);
  const withCheck = doneField !== undefined;
  return (
    <span
      className={cn(
        "flex min-h-8 min-w-0 flex-1 gap-2.5 pr-2",
        withCheck ? "pl-3.5" : "pl-6",
        active ? "items-start bg-selected py-1.75" : "h-full items-center"
      )}
      data-design="todo-title"
    >
      {withCheck ? (
        <span className={cn("flex", active && "pt-0.5")}>
          <TaskCheck done={done} task={task} />
        </span>
      ) : null}
      {active ? (
        <CellInput
          initial={initial}
          label="Rename item"
          onExit={commit("Text")}
          wrap
        />
      ) : (
        <button
          className="flex h-full min-w-0 flex-1 items-center gap-1.25 text-left text-label leading-4.5 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          data-cell={cellKey(task.id, field.id)}
          onClick={() => open(task.id)}
          type="button"
        >
          <TitleText done={done} field={field} task={task} />
        </button>
      )}
      {active ? null : (
        <TitleTail editable={field.editable} onRename={start} task={task} />
      )}
    </span>
  );
}
