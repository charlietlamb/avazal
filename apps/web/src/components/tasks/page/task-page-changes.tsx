import { formatIn } from "@avazal/ui/lib/time/format-date";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { RichTextView } from "@/components/chat/rich-text";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import type {
  TaskActivity,
  TaskActivityChange,
} from "@/components/tasks/comments/use-task-activity";
import {
  ActorAvatar,
  ChangeValue,
  isTextChange,
  SOMEONE,
} from "@/components/tasks/page/change-value";
import { DayGroups, TIME } from "@/components/tasks/page/task-page-timeline";
import { PANE_NOTE, PaneAction } from "@/components/tasks/pane/pane-section";

const NOTE =
  "mt-0.5 flex min-h-7 items-center pt-2 text-ink-faint text-xs leading-4";

const changeAt = (change: TaskActivityChange) => change.at;

function DiffSide({
  label,
  muted,
  value,
}: {
  readonly label: string;
  readonly muted: boolean;
  readonly value: TaskActivityChange["before"];
}) {
  return (
    <div className="flex gap-2">
      <span className="w-12 shrink-0 text-ink-faint text-xs leading-5">
        {label}
      </span>
      {value._tag === "Text" ? (
        <RichTextView
          className={cn(
            "min-w-0 flex-1 text-label leading-5",
            muted ? "text-ink-muted" : "text-ink-body"
          )}
          content={value.rich}
        />
      ) : (
        <span className="text-ink-subtle text-label leading-5">Empty</span>
      )}
    </div>
  );
}

function ChangeRow({
  change,
  onToggle,
  open,
}: {
  readonly change: TaskActivityChange;
  readonly onToggle: () => void;
  readonly open: boolean;
}) {
  const text = isTextChange(change);
  return (
    <>
      <div
        className="flex min-h-7 items-center gap-2"
        data-design="todo-page-change-row"
      >
        <span className="flex size-5 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
          <FieldIcon field={change.field} />
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-pre text-label leading-5">
          <span className="w-21 shrink-0 truncate font-medium text-ink-body">
            {change.field.name}
          </span>
          <ChangeValue
            className="shrink-0"
            field={change.field}
            tone="muted"
            value={change.before}
          />
          <span className="inline-flex px-0.5">
            <CaretRightIcon
              className="size-2.5 shrink-0 text-ink-subtle"
              weight="bold"
            />
          </span>
          <ChangeValue field={change.field} value={change.after} />
          <span className="flex-1" />
          <span className="inline-flex min-w-0 items-center gap-1">
            <ActorAvatar actor={change.actor} size="xs" />
            <span className="truncate text-ink-muted">
              {change.actor?.name ?? SOMEONE}
            </span>
          </span>
          <span className="ml-1 flex h-5 w-3 shrink-0 items-center justify-center">
            {text ? (
              <button
                aria-expanded={open}
                aria-label={open ? "Hide diff" : "Show diff"}
                className="flex size-4 items-center justify-center rounded-xs text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
                onClick={onToggle}
                type="button"
              >
                {open ? (
                  <CaretDownIcon className="size-2.5" weight="bold" />
                ) : (
                  <CaretRightIcon className="size-2.5" weight="bold" />
                )}
              </button>
            ) : null}
          </span>
        </div>
        <time className={TIME} dateTime={change.at.toISOString()}>
          {clock12(change.at)}
        </time>
      </div>
      {text && open ? (
        <div
          className="flex flex-col gap-2 pt-1 pb-2.5 pl-7"
          data-design="todo-page-diff"
        >
          <DiffSide label="Before" muted value={change.before} />
          <DiffSide label="After" muted={false} value={change.after} />
        </div>
      ) : null}
    </>
  );
}

export function TaskPageChanges({
  activity,
  onToggle,
  open,
}: {
  readonly activity: TaskActivity;
  readonly onToggle: (id: string) => void;
  readonly open: ReadonlySet<string>;
}) {
  const changes = activity.changes.toSorted(
    (left, right) => left.at.getTime() - right.at.getTime()
  );
  const [first] = changes;
  if (first === undefined) {
    return <p className={cn(PANE_NOTE, "py-3")}>No changes yet.</p>;
  }
  return (
    <div className="flex flex-col pb-10" data-design="todo-page-changes">
      {activity.hasMore ? (
        <div className="flex h-8 items-center">
          <PaneAction
            disabled={activity.loadingMore}
            onClick={() => activity.loadMore()}
          >
            Load older changes
          </PaneAction>
        </div>
      ) : null}
      <DayGroups at={changeAt} design="todo-page-change-days" items={changes}>
        {(day) =>
          day.map((change) => (
            <ChangeRow
              change={change}
              key={change.id}
              onToggle={() => onToggle(change.id)}
              open={open.has(change.id)}
            />
          ))
        }
      </DayGroups>
      {activity.hasMore ? null : (
        <p className={NOTE}>
          History starts {formatIn(first.at, "EEE d MMMM")}.
        </p>
      )}
    </div>
  );
}
