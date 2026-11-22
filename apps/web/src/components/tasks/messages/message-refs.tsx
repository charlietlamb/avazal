import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { ChatCircleIcon } from "@phosphor-icons/react";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";

type Glyph = "hash" | "lock" | "none";

export const MORE = "shrink-0 text-ink-subtle text-xs leading-4";

export function useRefName(ref: TaskRef) {
  const { conversation } = useLinkedMessage(ref);
  const name = conversation?.name ?? ref.label;
  if (name === null) {
    return { conversation, glyph: "none" as Glyph, name: "Message" };
  }
  const glyph: Glyph = conversation?.kind === "private" ? "lock" : "hash";
  return { conversation, glyph, name };
}

export function MessagePill({
  done,
  refValue,
}: {
  readonly done: boolean;
  readonly refValue: TaskRef;
}) {
  const { conversation, glyph, name } = useRefName(refValue);
  return (
    <InlineRef
      className={cn("text-label", done && "text-ink-faint")}
      data-design="todo-ref"
    >
      <InlineRef.Icon>
        {glyph === "none" ? (
          <ChatCircleIcon />
        ) : (
          <ChannelGlyph conversation={conversation} />
        )}
      </InlineRef.Icon>
      <InlineRef.Label>{name}</InlineRef.Label>
    </InlineRef>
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
