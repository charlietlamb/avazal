import { formatIn, nearDay } from "@avazal/ui/lib/time/format-date";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { groupByDay } from "@/chat/chat-time";
import { Message } from "@/components/chat/message/message";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";
import {
  ActorAvatar,
  ChangeValue,
  isTextChange,
  SOMEONE,
} from "@/components/tasks/page/change-value";
import {
  entryAt,
  type PageEvent,
  pageEvents,
  type TimelineEntry,
} from "@/components/tasks/page/page-timeline";

const NAME = "shrink-0 whitespace-pre font-medium text-ink-body";
const VERB = "shrink-0 whitespace-pre text-ink-muted";
export const TIME = "w-16 shrink-0 text-right text-ink-faint text-xs leading-4";

const headingOf = (at: Date, now: Date) =>
  nearDay(at, now) ?? formatIn(at, "EEEE d MMMM");

function ChangeSummary({ change }: { readonly change: TaskActivityChange }) {
  if (change.after._tag === "Empty") {
    return (
      <>
        <span className={VERB}>cleared</span>
        <span className="truncate text-ink-body">{change.field.name}</span>
      </>
    );
  }
  return (
    <>
      <span className={VERB}>
        {isTextChange(change) ? "edited" : `set ${change.field.name} to`}
      </span>
      {isTextChange(change) ? (
        <span className="truncate text-ink-body">{change.field.name}</span>
      ) : (
        <ChangeValue field={change.field} value={change.after} />
      )}
    </>
  );
}

function ChangeDetail({
  change,
  onDiff,
}: {
  readonly change: TaskActivityChange;
  readonly onDiff: (id: string) => void;
}) {
  return (
    <div className="flex min-h-6 items-center gap-2 text-xs leading-4">
      <span className="w-16 shrink-0 truncate text-ink-faint">
        {change.field.name}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 whitespace-pre">
        <ChangeValue field={change.field} tone="subtle" value={change.before} />
        <CaretRightIcon
          className="size-2.5 shrink-0 text-ink-subtle"
          weight="bold"
        />
        <ChangeValue field={change.field} value={change.after} />
        {isTextChange(change) ? (
          <button
            className="rounded-xs text-ink-muted outline-none hover:text-ink focus-visible:text-ink"
            onClick={() => onDiff(change.id)}
            type="button"
          >
            · View diff
          </button>
        ) : null}
      </span>
    </div>
  );
}

function ChangeEvent({
  changes,
  onDiff,
}: {
  readonly changes: readonly [TaskActivityChange, ...TaskActivityChange[]];
  readonly onDiff: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const [first] = changes;
  const many = changes.length > 1;
  const detailed = many || isTextChange(first);
  return (
    <div className="flex flex-col" data-design="todo-page-change">
      <div className="flex min-h-7 items-center gap-2">
        <ActorAvatar actor={first.actor} size="sm" />
        <p className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-label leading-5">
          <span className={NAME}>{first.actor?.name ?? SOMEONE}</span>
          {many ? (
            <>
              <span className={VERB}>changed</span>
              <span className="truncate text-ink-body">
                {changes.length} fields
              </span>
            </>
          ) : (
            <ChangeSummary change={first} />
          )}
        </p>
        <span className="flex shrink-0 items-center gap-1.5">
          {detailed ? (
            <button
              aria-expanded={open}
              aria-label={open ? "Hide changes" : "Show changes"}
              className="flex size-4 items-center justify-center rounded-xs text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
              onClick={() => setOpen(!open)}
              type="button"
            >
              {open ? (
                <CaretDownIcon className="size-2.5" weight="bold" />
              ) : (
                <CaretRightIcon className="size-2.5" weight="bold" />
              )}
            </button>
          ) : null}
          <time className={TIME} dateTime={first.at.toISOString()}>
            {clock12(first.at)}
          </time>
        </span>
      </div>
      {detailed && open ? (
        <div className="flex flex-col pb-1.5 pl-7">
          {changes.map((change) => (
            <ChangeDetail change={change} key={change.id} onDiff={onDiff} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CommentEvent({
  message,
}: {
  readonly message: Extract<PageEvent, { kind: "comment" }>["message"];
}) {
  return (
    <div className="py-1" data-design="todo-page-comment">
      <Message message={message} place="thread">
        <Message.Row className="gap-2 [&_.text-message]:text-label [&_.text-message]:leading-5 [&_[data-message-header]>.text-message]:font-medium [&_[data-message-header]>.text-message]:text-ink-body [&_[data-message-header]]:gap-2">
          <Message.Avatar size="sm" />
          <Message.Content>
            <Message.Header>
              <Message.Author />
              <Message.Time />
              <Message.Edited />
            </Message.Header>
            <Message.Body />
          </Message.Content>
        </Message.Row>
      </Message>
    </div>
  );
}

export function DayGroups<Item>({
  at,
  children,
  design,
  items,
}: {
  readonly at: (item: Item) => Date;
  readonly children: (items: readonly Item[]) => ReactNode;
  readonly design: string;
  readonly items: readonly Item[];
}) {
  const { now } = useChatDirectory();
  return (
    <div className="flex flex-col gap-0.5" data-design={design}>
      {groupByDay(items, at, now).map((day) => (
        <section className="flex flex-col gap-0.5" key={day.key}>
          <h3 className="flex h-8 shrink-0 items-end pb-1.5 font-medium text-ink-faint text-xs leading-4">
            {headingOf(at(day.items[0] as Item), now)}
          </h3>
          {children(day.items)}
        </section>
      ))}
    </div>
  );
}

export function TaskPageTimeline({
  onDiff,
  timeline,
}: {
  readonly onDiff: (id: string) => void;
  readonly timeline: readonly TimelineEntry[];
}) {
  return (
    <DayGroups at={entryAt} design="todo-page-timeline" items={timeline}>
      {(entries) =>
        pageEvents(entries).map((event) =>
          event.kind === "comment" ? (
            <CommentEvent key={event.message.id} message={event.message} />
          ) : (
            <ChangeEvent
              changes={event.changes}
              key={event.changes[0].id}
              onDiff={onDiff}
            />
          )
        )
      }
    </DayGroups>
  );
}
