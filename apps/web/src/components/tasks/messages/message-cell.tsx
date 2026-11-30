import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
  type TaskRef,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { type CellLook, EDITING } from "@/components/tasks/cells/cell-look";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { useCellEdit } from "@/components/tasks/cells/editors/use-cell-edit";
import { MessagesMenu } from "@/components/tasks/menus/messages-menu";
import { MessageCard } from "@/components/tasks/messages/message-card";
import { MessagePreview } from "@/components/tasks/messages/message-preview";
import { ChannelPill, MORE } from "@/components/tasks/messages/message-refs";
import { MessageSearchPicker } from "@/components/tasks/messages/message-search-picker";
import { useOpenRef } from "@/components/tasks/messages/use-message-jump";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { cellKey } from "@/tasks/cells/cell-focus";
import { refPaste } from "@/tasks/links/task-message";
import { isTaskDone } from "@/tasks/task-done";

const refValueOf = (
  raw: string,
  parse: (raw: string) => TaskRef | null
): FieldValue | null => {
  if (raw.trim() === "") {
    return EMPTY_VALUE;
  }
  const ref = parse(raw);
  return ref === null ? null : { _tag: "Refs", refs: [ref] };
};

export function MessageCell({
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
  const { doneField, save, setEditing } = useTasks(
    "doneField",
    "save",
    "setEditing"
  );
  const { active, start, value } = useCellEdit(task, field);
  const allowSlackFallback = look.place !== "pane";
  const open = useOpenRef(task, allowSlackFallback);
  const paste = refPaste(field);
  const [bad, setBad] = useState(false);
  const cell = cellKey(task.id, field.id);
  const refs = value._tag === "Refs" ? value.refs : [];
  const [first, ...rest] = refs;
  if (active && field.type._tag === "Ref" && field.type.accepts === "message") {
    return (
      <span className={cn(look.lane, EDITING)} data-design={design}>
        <MessageSearchPicker
          autoFocus
          onBlur={() => setEditing(null)}
          onCancel={() => setEditing(null)}
          onSelect={(ref) => {
            save(task.id, field.id, { _tag: "Refs", refs: [ref] });
            setEditing(null);
          }}
        />
      </span>
    );
  }
  if (active) {
    return (
      <span
        className={cn(
          look.lane,
          EDITING,
          bad && "inset-ring inset-ring-destructive/60"
        )}
        data-design={design}
      >
        <CellInput
          initial=""
          invalid={bad}
          label={field.name}
          onExit={(exit, raw) => {
            setBad(false);
            if (exit === "cancel") {
              setEditing(null);
              return true;
            }
            const next = refValueOf(raw, paste.parse);
            if (next === null && exit === "blur") {
              setEditing(null);
              return true;
            }
            if (next === null) {
              setBad(true);
              showTodoToast({ id: "todo:link", title: paste.invalid });
              return false;
            }
            if (next._tag !== "Empty") {
              save(task.id, field.id, next);
            }
            setEditing(null);
            return true;
          }}
          placeholder={paste.hint}
        />
      </span>
    );
  }
  if (first === undefined) {
    return field.editable ? (
      <button
        className={look.lane}
        data-cell={cell}
        data-design={design}
        onClick={start}
        type="button"
      >
        <span className={look.hint}>Add link</span>
      </button>
    ) : (
      <span
        className={look.lane}
        data-cell={cell}
        data-design={design}
        tabIndex={-1}
      />
    );
  }
  const pill = (
    <button
      className="flex min-w-0 rounded-tile outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
      data-cell={cell}
      onClick={(event) => open(first, event.metaKey || event.ctrlKey)}
      type="button"
    >
      <ChannelPill done={isTaskDone(task, doneField)} refValue={first} />
    </button>
  );
  const more =
    rest.length === 0 ? null : (
      <MessagesMenu
        allowSlackFallback={allowSlackFallback}
        refs={refs}
        task={task}
      >
        <span className={MORE}>+{rest.length}</span>
      </MessagesMenu>
    );
  const message = first.kind === "message";
  if (look.place === "pane") {
    return (
      <div
        className={cn(look.lane, "flex-col items-start gap-1.5")}
        data-design={design}
      >
        {message ? (
          <MessageCard
            onOpen={(newTab) => open(first, newTab)}
            refValue={first}
          />
        ) : (
          pill
        )}
        {more}
      </div>
    );
  }
  return (
    <span className={look.lane} data-design={design}>
      {message ? (
        <MessagePreview refValue={first}>{pill}</MessagePreview>
      ) : (
        pill
      )}
      {more}
    </span>
  );
}
