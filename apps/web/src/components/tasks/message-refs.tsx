import { parseSlackLink } from "@avazal/schema/slack-link";
import type { TaskRef } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowGlyph, LockGlyph } from "@/components/tasks/sheet-icons";

type Glyph = "hash" | "lock" | "none";

export const MORE = "shrink-0 text-ink-subtle text-xs leading-4";

export function useRefName(ref: TaskRef): { glyph: Glyph; name: string } {
  const { conversations } = useChatDirectory();
  const channel = parseSlackLink(ref.url)?.channel;
  const conversation =
    channel === null || channel === undefined
      ? undefined
      : conversations.get(channel);
  const name = conversation?.name ?? ref.label;
  if (name === null) {
    return { glyph: "none", name: "Message" };
  }
  return { glyph: conversation?.kind === "private" ? "lock" : "hash", name };
}

export function MessagePill({
  done,
  refValue,
}: {
  readonly done: boolean;
  readonly refValue: TaskRef;
}) {
  const { glyph, name } = useRefName(refValue);
  return (
    <span
      className="flex h-5 min-w-0 items-center gap-0.75 overflow-hidden rounded-item bg-chip px-1.5 group-hover/pill:bg-selected"
      data-design="todo-ref"
    >
      {glyph === "hash" ? (
        <span className="text-ink-faint text-xs leading-4">#</span>
      ) : null}
      {glyph === "lock" ? <LockGlyph className="text-ink-faint" /> : null}
      <span
        className={cn(
          "min-w-0 truncate font-medium text-xs leading-4",
          done ? "text-ink-faint" : "text-ink-secondary",
          "group-hover/pill:text-ink"
        )}
      >
        {name}
      </span>
      <ArrowGlyph className="hidden shrink-0 text-ink group-hover/pill:block" />
    </span>
  );
}

export function MessageRefs({
  done,
  refs,
}: {
  readonly done: boolean;
  readonly refs: readonly TaskRef[];
}) {
  const [first, ...rest] = refs;
  if (first === undefined) {
    return null;
  }
  return (
    <>
      <MessagePill done={done} refValue={first} />
      {rest.length === 0 ? null : <span className={MORE}>+{rest.length}</span>}
    </>
  );
}
