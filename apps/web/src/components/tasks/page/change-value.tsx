import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { FieldValue, TaskField } from "@avazal/schema/tasks/tasks";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { FieldView } from "@/components/tasks/cells/field-view";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";
import { useTasks } from "@/components/tasks/tasks-context";

export const SOMEONE = "Someone";

export const isTextChange = (change: TaskActivityChange) =>
  change.before._tag === "Text" || change.after._tag === "Text";

const linesOf = (value: FieldValue) =>
  value._tag === "Text" ? plainText(value.rich).split("\n").length : 0;

export function ActorAvatar({
  actor,
  size,
}: {
  readonly actor: TaskActivityChange["actor"];
  readonly size: "row" | "sm";
}) {
  const name = actor?.name ?? SOMEONE;
  return (
    <ChatAvatar
      size={size}
      speaker={{
        emoji: null,
        id: name,
        imageUrl: actor?.image ?? null,
        isApp: false,
        name,
      }}
    />
  );
}

export function ChangeValue({
  className,
  faint = false,
  field,
  value,
}: {
  readonly className?: string;
  readonly faint?: boolean;
  readonly field: TaskField;
  readonly value: FieldValue;
}) {
  const { today } = useTasks("today");
  const tone = faint ? "text-ink-subtle" : "text-ink-body";
  if (value._tag === "Empty") {
    return <span className={cn("text-ink-subtle", className)}>Empty</span>;
  }
  if (value._tag === "Text") {
    return (
      <span className={cn(tone, className)}>
        {plural(linesOf(value), "line")}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 [&_.truncate]:text-[length:inherit] [&_.truncate]:leading-[inherit]",
        tone,
        className
      )}
    >
      <FieldView
        context={{ done: false, faint, place: "list", today }}
        field={field}
        value={value}
      />
    </span>
  );
}
