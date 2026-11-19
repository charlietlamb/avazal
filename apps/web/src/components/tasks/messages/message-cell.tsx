import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { type CellLook, EDITING } from "@/components/tasks/cells/cell-look";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { useCellEdit } from "@/components/tasks/cells/editors/use-cell-edit";
import { MessagesMenu } from "@/components/tasks/menus/messages-menu";
import { MessageCard } from "@/components/tasks/messages/message-card";
import { MessagePreview } from "@/components/tasks/messages/message-preview";
import { MessagePill, MORE } from "@/components/tasks/messages/message-refs";
import { useMessageJump } from "@/components/tasks/messages/use-message-jump";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { cellKey } from "@/tasks/cells/cell-focus";
import { isTaskDone } from "@/tasks/task-done";

const NOT_A_LINK = "That isn't a Slack message link";

const messageValue = (raw: string): FieldValue | null => {
  const url = raw.trim();
  if (url === "") {
    return EMPTY_VALUE;
  }
  return parseSlackLink(url)?.message == null
    ? null
    : { _tag: "Refs", refs: [{ kind: "message", url, label: null }] };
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
  const { doneField, save, setEditing } = useTasks();
  const { active, start, value } = useCellEdit(task, field);
  const allowSlackFallback = look.place === "sheet";
  const jump = useMessageJump(allowSlackFallback);
  const [bad, setBad] = useState(false);
  const cell = cellKey(task.id, field.id);
  const refs = value._tag === "Refs" ? value.refs : [];
  const [first, ...rest] = refs;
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
            const next = messageValue(raw);
            if (next === null && exit === "blur") {
              setEditing(null);
              return true;
            }
            if (next === null) {
              setBad(true);
              showTodoToast({ id: "todo:link", title: NOT_A_LINK });
              return false;
            }
            if (next._tag !== "Empty") {
              save(task.id, field.id, next);
            }
            setEditing(null);
            return true;
          }}
          placeholder="Paste a Slack link"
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
      className="group/pill flex min-w-0 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
      data-cell={cell}
      onClick={(event) => jump(task, first, event.metaKey || event.ctrlKey)}
      type="button"
    >
      <MessagePill done={isTaskDone(task, doneField)} refValue={first} />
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
  if (look.place === "pane") {
    return (
      <span
        className={cn(look.lane, "flex-col items-start gap-1.5")}
        data-design={design}
      >
        <MessageCard
          fallback={pill}
          onOpen={(newTab) => jump(task, first, newTab)}
          refValue={first}
        />
        {more}
      </span>
    );
  }
  return (
    <span className={look.lane} data-design={design}>
      <MessagePreview refValue={first}>{pill}</MessagePreview>
      {more}
    </span>
  );
}
