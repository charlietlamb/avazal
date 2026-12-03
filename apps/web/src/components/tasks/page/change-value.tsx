import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { FieldValue, TaskField } from "@avazal/schema/tasks/tasks";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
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
  readonly size: "sm" | "xs";
}) {
  const { members } = useChatDirectory();
  const name = actor?.name ?? SOMEONE;
  const member = members
    .values()
    .find((entry) => entry.kind === "person" && entry.name === name);
  return (
    <ChatAvatar
      size={size}
      speaker={{
        emoji: null,
        id: member?.externalId ?? name,
        imageUrl: actor?.image ?? member?.avatarUrl ?? null,
        isApp: false,
        name,
      }}
    />
  );
}

const TONE = {
  body: "text-ink-body",
  muted: "text-ink-muted",
  subtle: "text-ink-subtle",
} as const;

export function ChangeValue({
  className,
  field,
  tone = "body",
  value,
}: {
  readonly className?: string;
  readonly field: TaskField;
  readonly tone?: keyof typeof TONE;
  readonly value: FieldValue;
}) {
  const { today } = useTasks("today");
  if (value._tag === "Empty") {
    return <span className={cn(TONE.subtle, className)}>Empty</span>;
  }
  if (value._tag === "Text") {
    return (
      <span className={cn(TONE[tone], className)}>
        {plural(linesOf(value), "line")}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 [&_.truncate]:text-[length:inherit] [&_.truncate]:text-inherit [&_.truncate]:leading-[inherit]",
        TONE[tone],
        className
      )}
    >
      <FieldView
        context={{ done: false, faint: false, place: "list", today }}
        field={field}
        value={value}
      />
    </span>
  );
}
