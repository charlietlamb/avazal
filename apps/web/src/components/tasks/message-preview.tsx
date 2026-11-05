import { ExternalId } from "@avazal/schema/chat-ids";
import { previewText } from "@avazal/schema/chat-rich-text";
import { parseSlackLink } from "@avazal/schema/slack-link";
import type { TaskRef } from "@avazal/schema/tasks";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@avazal/ui/components/preview-card";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { memberName, memberSpeaker } from "@/chat/chat-directory";
import { repliesQuery } from "@/chat/chat-queries";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { formatTaskDate, isoDayOf } from "@/tasks/task-date";

const HOVER_MS = 400;

function PreviewBody({ refValue }: { readonly refValue: TaskRef }) {
  const { conversations, members, workspaceId } = useChatDirectory();
  const { today } = useTasks();
  const link = parseSlackLink(refValue.url);
  const conversation =
    link?.channel == null ? undefined : conversations.get(link.channel);
  const thread = useQuery(
    repliesQuery(
      workspaceId,
      conversation?.id ?? null,
      link?.message == null ? null : ExternalId.make(link.message)
    )
  ).data;
  const message = thread?.root;
  if (message === undefined || conversation === undefined) {
    return null;
  }
  const author =
    message.author._tag === "Member" ? message.author.memberId : null;
  return (
    <div className="flex w-70 flex-col gap-1 px-2.75 py-2.25">
      <div className="flex items-center gap-1.5">
        {author === null ? null : (
          <ChatAvatar size="xs" speaker={memberSpeaker(members, author)} />
        )}
        <span className="font-semibold text-ink text-xs leading-4">
          {author === null ? "Slack" : memberName(members, author)}
        </span>
        <span className="text-ink-faint text-xs leading-4">
          {`${formatTaskDate(isoDayOf(message.sentAt), today)} in #${conversation.name}`}
        </span>
      </div>
      <p className="line-clamp-3 text-ink-body text-label leading-4.5">
        {previewText(message.content) ?? ""}
      </p>
      <span className="text-ink-faint text-xs leading-4">
        Go to message · ⌘ click for a new tab
      </span>
    </div>
  );
}

export function MessagePreview({
  children,
  refValue,
}: {
  readonly children: ReactElement;
  readonly refValue: TaskRef;
}) {
  const [open, setOpen] = useState(false);
  return (
    <PreviewCard onOpenChange={setOpen} open={open}>
      <PreviewCardTrigger delay={HOVER_MS} render={children} />
      {open ? (
        <PreviewCardContent
          align="start"
          className="p-0"
          data-design="todo-message-preview"
          side="bottom"
          sideOffset={4}
        >
          <PreviewBody refValue={refValue} />
        </PreviewCardContent>
      ) : null}
    </PreviewCard>
  );
}
