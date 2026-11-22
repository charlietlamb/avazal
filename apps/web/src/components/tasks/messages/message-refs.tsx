import type { TaskRef, TaskRefKind } from "@avazal/schema/tasks/tasks";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import {
  ChatCircleIcon,
  FileTextIcon,
  type Icon,
  NoteIcon,
  PaperclipIcon,
} from "@phosphor-icons/react";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";

type Glyph = "hash" | "lock" | "none";

export const MORE = "shrink-0 text-ink-subtle text-xs leading-4";

const REF_LOOKS: Readonly<
  Record<TaskRefKind, { readonly icon: Icon; readonly name: string }>
> = {
  message: { icon: ChatCircleIcon, name: "Message" },
  channel: { icon: ChatCircleIcon, name: "Channel" },
  file: { icon: PaperclipIcon, name: "File" },
  canvas: { icon: NoteIcon, name: "Canvas" },
  record: { icon: FileTextIcon, name: "Item" },
};

const IN_CONVERSATION: ReadonlySet<TaskRefKind> = new Set([
  "message",
  "channel",
]);

export function useRefName(ref: TaskRef) {
  const { conversation } = useLinkedMessage(ref);
  const name = conversation?.name ?? ref.label;
  if (name === null || !IN_CONVERSATION.has(ref.kind)) {
    return {
      conversation,
      glyph: "none" as Glyph,
      name: name ?? REF_LOOKS[ref.kind].name,
    };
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
  const RefIcon = REF_LOOKS[refValue.kind].icon;
  return (
    <InlineRef
      className={cn("text-label", done && "text-ink-faint")}
      data-design="todo-ref"
    >
      <InlineRef.Icon>
        {glyph === "none" ? (
          <RefIcon />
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
