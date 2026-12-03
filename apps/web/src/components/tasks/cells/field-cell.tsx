import { EMPTY_RICH_TEXT } from "@avazal/schema/chat/messages/rich-text";
import type {
  FieldKind,
  FieldType,
  FieldValue,
  Task,
  TaskField,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { type MouseEvent, memo, useState } from "react";
import { AgentEmptyTrigger } from "@/components/tasks/agents/agent-empty-trigger";
import { type CellLook, EDITING } from "@/components/tasks/cells/cell-look";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { ChannelEditor } from "@/components/tasks/cells/editors/channel-editor";
import { CheckboxEditor } from "@/components/tasks/cells/editors/checkbox-editor";
import { FIELD_EDITORS } from "@/components/tasks/cells/editors/field-editors";
import { LazyEditor } from "@/components/tasks/cells/editors/lazy-editor";
import {
  type Point,
  RichCellInput,
} from "@/components/tasks/cells/editors/rich-cell-input";
import { useCellEdit } from "@/components/tasks/cells/editors/use-cell-edit";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { FieldView } from "@/components/tasks/cells/field-view";
import { MessageCell } from "@/components/tasks/messages/message-cell";
import { useTasks } from "@/components/tasks/tasks-context";
import { cellKey } from "@/tasks/cells/cell-focus";
import { isBlankValue, shownValue } from "@/tasks/cells/shown-value";
import { isInputKind } from "@/tasks/cells/value-input";
import { isTaskDone } from "@/tasks/task-done";

const HINTS: Readonly<Record<FieldKind, string>> = {
  Text: "Add",
  Choice: "Add",
  Person: "Assign",
  Date: "Set date",
  Number: "Add",
  Checkbox: "Add",
  Rating: "Add",
  Vote: "Add",
  Link: "Add",
  Contact: "Add",
  Ref: "Add link",
  Agent: "Pick",
  Unknown: "Add",
};

const editorOf = (type: FieldType) =>
  type._tag === "Ref" && type.accepts === "channel"
    ? ChannelEditor
    : FIELD_EDITORS[type._tag];

function editorTrigger(kind: FieldKind, lane: string, empty: boolean) {
  if (kind !== "Agent") {
    return { lane };
  }
  return {
    label: empty ? "Assign agent" : undefined,
    lane: cn(lane, "group/agent"),
  };
}

const saveEditor = <Save,>(kind: FieldKind, pickAgent: Save, save: Save) =>
  kind === "Agent" ? pickAgent : save;

const clickPoint = (event: MouseEvent): Point | null =>
  event.detail > 0 ? { x: event.clientX, y: event.clientY } : null;

const dateGlyph = (field: TaskField, look: CellLook) =>
  look.named && field.type._tag === "Date" ? <FieldIcon field={field} /> : null;

function EmptyHint({
  field,
  look,
}: {
  readonly field: TaskField;
  readonly look: CellLook;
}) {
  if (field.type._tag === "Agent") {
    return <AgentEmptyTrigger />;
  }
  return look.named ? (
    <span className={look.hint}>
      <FieldIcon field={field} />
      <span className="truncate">{field.name}</span>
    </span>
  ) : (
    <span className={look.hint}>{HINTS[field.type._tag]}</span>
  );
}

export const FieldCell = memo(function FieldCell({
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
  const { doneField, pickAgent, save, today } = useTasks(
    "doneField",
    "pickAgent",
    "save",
    "today"
  );
  const { active, commit, commitRich, initial, start, value } = useCellEdit(
    task,
    field
  );
  const [clicked, setClicked] = useState<Point | null>(null);
  const open = (event: MouseEvent) => {
    setClicked(clickPoint(event));
    start();
  };
  const empty = isBlankValue(field, value);
  const view = empty ? (
    <EmptyHint field={field} look={look} />
  ) : (
    <>
      {dateGlyph(field, look)}
      <FieldView
        context={{
          done: isTaskDone(task, doneField),
          faint: look.faint,
          place: look.place,
          today,
        }}
        field={field}
        value={shownValue(field, value)}
      />
    </>
  );
  const kind = field.type._tag;
  const cell = cellKey(task.id, field.id);
  const Editor = editorOf(field.type);
  if (kind === "Ref" && Editor === null) {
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
  if (Editor !== null) {
    const saveValue = saveEditor(kind, pickAgent, save);
    const props = {
      cell,
      design,
      field,
      ...editorTrigger(kind, look.lane, empty),
      save: (next: FieldValue) => saveValue(task.id, field.id, next),
      value,
      view,
    };
    return kind === "Checkbox" ? (
      <CheckboxEditor {...props} />
    ) : (
      <LazyEditor editor={Editor} {...props} />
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
  if (active && kind === "Text") {
    const pane = look.place === "pane";
    return (
      <span
        className={cn(look.lane, pane ? "items-start" : EDITING)}
        data-design={design}
      >
        <RichCellInput
          at={clicked}
          card={pane}
          className={cn(
            "text-label leading-5",
            !pane && "max-h-full overflow-hidden leading-4.5"
          )}
          initial={value._tag === "Text" ? value.rich : EMPTY_RICH_TEXT}
          label={field.name}
          onExit={commitRich}
        />
      </span>
    );
  }
  if (active && look.place === "pane") {
    return (
      <span
        className={cn(look.lane, EDITING, "items-start")}
        data-design={design}
      >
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
      onClick={open}
      type="button"
    >
      {view}
    </button>
  );
});
