import { clock12 } from "@avazal/ui/lib/time/time-label";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { FieldView } from "@/components/tasks/cells/field-view";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";
import { useTasks } from "@/components/tasks/tasks-context";

const SOMEONE = "Someone";

export function TaskActivityRow({
  change,
}: {
  readonly change: TaskActivityChange;
}) {
  const { today } = useTasks("today");
  const name = change.actor?.name ?? SOMEONE;
  return (
    <div className="flex items-start gap-2.5" data-design="todo-activity">
      <span className="flex w-6 shrink-0 justify-center pt-0.5">
        <ChatAvatar
          size="row"
          speaker={{
            emoji: null,
            id: name,
            imageUrl: change.actor?.image ?? null,
            isApp: false,
            name,
          }}
        />
      </span>
      <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 text-ink-muted text-xs leading-5.5">
        <span className="font-medium text-ink-body">{name}</span>
        {change.after._tag === "Empty" ? (
          <span>cleared {change.field.name}</span>
        ) : (
          <>
            <span>set {change.field.name} to</span>
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
              <FieldView
                context={{ done: false, faint: false, place: "list", today }}
                field={change.field}
                value={change.after}
              />
            </span>
          </>
        )}
        <time className="text-ink-faint" dateTime={change.at.toISOString()}>
          {clock12(change.at)}
        </time>
      </p>
    </div>
  );
}
