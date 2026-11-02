import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
  type TaskField,
} from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LinkInline } from "@/components/chat/rich/link-inline";
import { ChoiceView } from "@/components/tasks/choice-view";
import { PeopleView } from "@/components/tasks/people-view";
import { RichLine } from "@/components/tasks/rich-line";
import { TaskCheckbox } from "@/components/tasks/task-checkbox";
import { formatTaskDate } from "@/tasks/value-input";

export interface FieldViewContext {
  readonly done: boolean;
  readonly today: string;
}

type Render = (
  value: FieldValue,
  field: TaskField,
  context: FieldViewContext
) => ReactNode;

const VALUE = "truncate text-ink-body text-label";
const RATING_STAR = "★";

const numberView: Render = (value, field) =>
  value._tag === "Number" ? (
    <span
      className={cn(VALUE, "tabular-nums", field.system && "text-ink-muted")}
    >
      {value.value.toLocaleString()}
    </span>
  ) : null;

const textView: Render = (value, field) =>
  value._tag === "Text" ? (
    <RichLine
      className={cn(VALUE, field.role === "title" && "text-ink")}
      rich={value.rich}
    />
  ) : null;

const linkView = (url: string) => (
  <LinkInline inline={{ _tag: "Link", url }} key={url} />
);

const VIEWS: Readonly<Record<FieldKind, Render>> = {
  Text: textView,
  Unknown: textView,
  Number: numberView,
  Choice: (value, field) =>
    value._tag === "Choices" && field.type._tag === "Choice" ? (
      <ChoiceView ids={value.ids} type={field.type} />
    ) : null,
  Person: (value, field) =>
    value._tag === "People" ? (
      <PeopleView ids={value.ids} muted={field.system} />
    ) : null,
  Date: (value, field, { done, today }) =>
    value._tag === "Date" ? (
      <span
        className={cn(
          VALUE,
          field.system && "text-ink-muted",
          !(done || field.system) && value.date < today && "text-attention"
        )}
      >
        {formatTaskDate(value.date, today)}
      </span>
    ) : null,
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
  Vote: (value) =>
    value._tag === "Number" ? (
      <span className={cn(VALUE, "tabular-nums")}>▲ {value.value}</span>
    ) : null,
  Link: (value) => (value._tag === "Link" ? linkView(value.url) : null),
  Ref: (value) =>
    value._tag === "Refs" ? (
      <span className="flex min-w-0 items-center gap-1 overflow-hidden">
        {value.refs.map((ref) => linkView(ref.url))}
      </span>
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
