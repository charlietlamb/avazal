import { nearDay } from "@avazal/ui/lib/time/format-date";
import { clock12, weekStamp } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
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
import { PANE_NOTE, PaneAction } from "@/components/tasks/pane/pane-section";

const CELL = "px-2.5";
const INNER = "flex min-w-0 items-center gap-1.5";
const HEAD =
  "h-8 px-2.5 text-left font-medium text-ink-faint text-xs leading-4";
const VALUE = "truncate whitespace-pre text-label leading-4.5";
const COLUMNS = ["Field", "Before", "After", "By"] as const;
const WIDTHS = ["w-27", "w-30", "w-34", "w-39", ""] as const;

const whenOf = (at: Date, now: Date) =>
  `${nearDay(at, now) ?? weekStamp(at, now)} ${clock12(at)}`;

function TextDiff({ change }: { readonly change: TaskActivityChange }) {
  const side = (
    label: string,
    value: TaskActivityChange["before"],
    faint: boolean
  ) => (
    <div className="flex flex-1 flex-col gap-1.5">
      <span className="font-medium text-ink-faint text-xs leading-4">
        {label}
      </span>
      {value._tag === "Text" ? (
        <RichTextView
          className={cn(
            "text-label leading-5",
            faint ? "text-ink-muted" : "text-ink-body"
          )}
          content={value.rich}
        />
      ) : (
        <span className="text-ink-subtle text-label leading-5">Empty</span>
      )}
    </div>
  );
  return (
    <tr className="border-border-subtle border-b bg-alpha-4">
      <td colSpan={COLUMNS.length + 1}>
        <div className="flex gap-6 pt-3 pr-2.5 pb-4 pl-8.5">
          {side("Before", change.before, true)}
          {side("After", change.after, false)}
        </div>
      </td>
    </tr>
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
  const { now } = useChatDirectory();
  const text = isTextChange(change);
  const expanded = text && open;
  return (
    <>
      <tr
        className={cn(
          "h-9 border-border-subtle border-b",
          expanded && "bg-alpha-4"
        )}
      >
        <td className={CELL}>
          <span className={INNER}>
            <span className="flex size-3.5 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
              <FieldIcon field={change.field} />
            </span>
            <span className={cn(VALUE, "text-ink-body")}>
              {change.field.name}
            </span>
          </span>
        </td>
        <td className={CELL}>
          <span className={INNER}>
            <ChangeValue
              className={VALUE}
              faint
              field={change.field}
              value={change.before}
            />
          </span>
        </td>
        <td className={CELL}>
          <span className={INNER}>
            <ChangeValue
              className={VALUE}
              field={change.field}
              value={change.after}
            />
          </span>
        </td>
        <td className={CELL}>
          <span className={INNER}>
            <ActorAvatar actor={change.actor} size="row" />
            <span className={cn(VALUE, "text-ink-body")}>
              {change.actor?.name ?? SOMEONE}
            </span>
          </span>
        </td>
        <td className={CELL}>
          <span className={cn(INNER, "justify-end")}>
            {text ? (
              <button
                aria-expanded={open}
                aria-label={open ? "Hide diff" : "Show diff"}
                className="mr-auto flex size-4 items-center justify-center rounded-xs text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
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
            <time
              className="whitespace-pre text-ink-faint text-xs leading-4"
              dateTime={change.at.toISOString()}
            >
              {whenOf(change.at, now)}
            </time>
          </span>
        </td>
      </tr>
      {expanded ? <TextDiff change={change} /> : null}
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
    (left, right) => right.at.getTime() - left.at.getTime()
  );
  if (changes.length === 0) {
    return <p className={cn(PANE_NOTE, "py-3")}>No changes yet.</p>;
  }
  return (
    <div className="flex flex-col" data-design="todo-page-changes">
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          {WIDTHS.map((width, index) => (
            <col className={width} key={COLUMNS[index] ?? "when"} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-border border-b">
            {COLUMNS.map((label) => (
              <th className={HEAD} key={label} scope="col">
                {label}
              </th>
            ))}
            <th className={cn(HEAD, "text-right")} scope="col">
              When
            </th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <ChangeRow
              change={change}
              key={change.id}
              onToggle={() => onToggle(change.id)}
              open={open.has(change.id)}
            />
          ))}
        </tbody>
      </table>
      {activity.hasMore ? (
        <div className="flex h-10 items-center">
          <PaneAction
            disabled={activity.loadingMore}
            onClick={() => activity.loadMore()}
          >
            Load older changes
          </PaneAction>
        </div>
      ) : null}
    </div>
  );
}
