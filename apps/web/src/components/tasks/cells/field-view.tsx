import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LinkInline } from "@/components/chat/rich/links/link-inline";
import { RichTextView } from "@/components/chat/rich-text";
import { AgentView } from "@/components/tasks/agents/agent-view";
import type { CellPlace } from "@/components/tasks/cells/cell-look";
import { ChoiceView } from "@/components/tasks/cells/choice-view";
import { PeopleView } from "@/components/tasks/cells/people-view";
import { RichLine } from "@/components/tasks/cells/rich-line";
import { TaskCheckbox } from "@/components/tasks/cells/task-checkbox";
import { MessageRefs } from "@/components/tasks/messages/message-refs";
import { formatTaskDate } from "@/tasks/cells/task-date";

export interface FieldViewContext {
  readonly done: boolean;
  readonly faint: boolean;
  readonly place: CellPlace;
  readonly today: string;
}

type Render = (
  value: FieldValue,
  field: TaskField,
  context: FieldViewContext
) => ReactNode;

const RATING_STAR = "★";

const valueClass = (faint: boolean, ...rest: (string | false)[]) =>
  cn(
    "truncate text-label leading-4.5",
    faint ? "text-ink-faint" : "text-ink-body",
    ...rest
  );

const numberView: Render = (value, field, { faint }) =>
  value._tag === "Number" ? (
    <span
      className={valueClass(
        faint,
        "tabular-nums",
        field.system && !faint && "text-ink-muted"
      )}
    >
      {value.value.toLocaleString()}
    </span>
  ) : null;

const textView: Render = (value, field, { faint, place }) => {
  if (value._tag !== "Text") {
    return null;
  }
  return place === "pane" ? (
    <RichTextView
      className={cn(
        "text-label leading-5",
        faint ? "text-ink-faint" : "text-ink-body"
      )}
      content={value.rich}
    />
  ) : (
    <RichLine
      className={valueClass(
        faint,
        field.role === "title" && !faint && "text-ink"
      )}
      rich={value.rich}
    />
  );
};

const linkView = (url: string) => (
  <LinkInline inline={{ _tag: "Link", url }} key={url} />
);

const dateView: Render = (value, field, { done, faint, place, today }) => {
  if (value._tag !== "Date") {
    return null;
  }
  const overdue = !(done || field.system) && value.date < today;
  if (place === "list") {
    return (
      <span
        className={valueClass(
          faint,
          "text-xs",
          overdue ? "text-attention" : !faint && "text-ink-muted"
        )}
        data-design={overdue ? "todo-overdue" : undefined}
      >
        {formatTaskDate(value.date, today)}
      </span>
    );
  }
  return (
    <>
      {overdue ? (
        <span
          aria-label="Overdue"
          className="size-1.5 shrink-0 rounded-full bg-attention"
          data-design="todo-overdue"
          role="img"
        />
      ) : null}
      <span
        className={valueClass(
          faint,
          field.system && !faint && "text-ink-muted"
        )}
      >
        {formatTaskDate(value.date, today)}
      </span>
    </>
  );
};

const VIEWS: Readonly<Record<FieldKind, Render>> = {
  Text: textView,
  Unknown: textView,
  Number: numberView,
  Choice: (value, field, { faint, place }) =>
    value._tag === "Choices" && field.type._tag === "Choice" ? (
      <ChoiceView
        bare={place === "list"}
        done={faint}
        ids={value.ids}
        type={field.type}
      />
    ) : null,
  Person: (value, field, { faint, place }) =>
    value._tag === "People" ? (
      <PeopleView
        done={faint}
        ids={value.ids}
        muted={field.system}
        place={place}
      />
    ) : null,
  Date: dateView,
  Checkbox: (value) => (
    <TaskCheckbox checked={value._tag === "Checkbox" && value.checked} />
  ),
  Rating: (value, field) =>
    value._tag === "Number" && field.type._tag === "Rating" ? (
      <span className="text-ink-body text-label tracking-widest">
        {RATING_STAR.repeat(value.value)}
        <span className="text-ink-ghost">
          {RATING_STAR.repeat(Math.max(0, field.type.max - value.value))}
        </span>
      </span>
    ) : null,
  Vote: (value, _field, { faint }) =>
    value._tag === "Number" ? (
      <span className={valueClass(faint, "tabular-nums")}>▲ {value.value}</span>
    ) : null,
  Link: (value) => (value._tag === "Link" ? linkView(value.url) : null),
  Contact: (value, _field, { faint }) =>
    value._tag === "Contact" ? (
      <span className={valueClass(faint)}>{value.value}</span>
    ) : null,
  Ref: (value, _field, { faint }) =>
    value._tag === "Refs" ? (
      <MessageRefs done={faint} refs={value.refs} />
    ) : null,
  Agent: (value, _field, { done, place }) =>
    value._tag === "Agent" ? (
      <AgentView claim={value.claim} done={done} place={place} />
    ) : null,
};

export function FieldView({
  context,
  field,
  value,
}: {
  readonly context: FieldViewContext;
  readonly field: TaskField;
  readonly value: FieldValue | undefined;
}) {
  return VIEWS[field.type._tag](value ?? EMPTY_VALUE, field, context);
}
