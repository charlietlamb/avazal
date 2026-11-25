import type { ThreadPage } from "@avazal/schema/chat/api/read";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { PreviewText } from "@/components/chat/rich/inline/preview-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { formatTaskDate, isoDayOf } from "@/tasks/cells/task-date";

export function MessagePreviewBody({
  channel,
  thread,
}: {
  readonly channel: string;
  readonly thread: ThreadPage;
}) {
  const { members } = useChatDirectory();
  const { today } = useTasks("today");
  const message = thread.root;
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
          {`${formatTaskDate(isoDayOf(message.sentAt), today)} in #${channel}`}
        </span>
      </div>
      <p className="line-clamp-3 text-ink-body text-label leading-4.5">
        <PreviewText content={message.content} />
      </p>
      <span className="text-ink-faint text-xs leading-4">
        Go to message · ⌘ click for a new tab
      </span>
    </div>
  );
}
