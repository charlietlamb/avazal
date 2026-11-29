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
import { useQuery } from "@tanstack/react-query";
import {
  conversationTitle,
  isChannel,
  speakerOf,
} from "@/chat/directory/chat-directory";
import { ChannelGlyph } from "@/components/chat/rich/inline/channel-glyph";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { linkedMessageQuery } from "@/components/tasks/messages/linked-message-query";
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
  const { conversation, messageId } = useLinkedMessage(ref);
  const { workspaceId, members } = useChatDirectory();
  const message = useQuery({
    ...linkedMessageQuery(workspaceId, conversation?.id ?? null, messageId),
    enabled: false,
  }).data;
  const author =
    ref.kind === "message" && message !== undefined
      ? speakerOf(message.author, members).name
      : null;
  const name =
    conversation === undefined
      ? ref.label
      : conversationTitle(conversation, members);
  if (name === null || !IN_CONVERSATION.has(ref.kind)) {
    return {
      conversation,
      author,
      glyph: "none" as Glyph,
      name: name ?? REF_LOOKS[ref.kind].name,
    };
  }
  let glyph: Glyph = "none";
  if (isChannel(conversation)) {
    glyph = conversation?.kind === "private" ? "lock" : "hash";
  }
  return { conversation, author, glyph, name };
}

export function MessagePill({
  className,
  done,
  refValue,
}: {
  readonly className?: string;
  readonly done: boolean;
  readonly refValue: TaskRef;
}) {
  const { conversation, author, glyph, name } = useRefName(refValue);
  const RefIcon = REF_LOOKS[refValue.kind].icon;
  return (
    <InlineRef
      aria-label={`${author === null ? "" : `${author} in `}${glyph === "hash" ? "#" : ""}${name}`}
      className={cn("text-label", done && "text-ink-faint", className)}
      data-design="todo-ref"
    >
      {author === null ? null : (
        <InlineRef.Label>
          {author} <span className="text-ink-faint">in</span>
        </InlineRef.Label>
      )}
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
