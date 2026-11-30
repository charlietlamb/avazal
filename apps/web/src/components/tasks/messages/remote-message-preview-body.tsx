import type { RemoteMessageHit } from "@avazal/schema/chat/api/search";
import type { Member } from "@avazal/schema/chat/chat";
import { membersById, speakerOf } from "@/chat/directory/chat-directory";
import { sharedMessageTime } from "@/chat/messages/shared-message-content";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function RemoteMessagePreviewBody({
  authors,
  message,
}: {
  readonly authors: readonly Member[];
  readonly message: RemoteMessageHit;
}) {
  const directory = useChatDirectory();
  const members = new Map([...directory.members, ...membersById(authors)]);
  const conversation = directory.conversations.get(message.conversationId);
  const author =
    message.author ??
    (message.authorId === null
      ? { _tag: "Unknown" as const }
      : { _tag: "Member" as const, memberId: message.authorId });
  const speaker = author._tag === "Unknown" ? null : speakerOf(author, members);
  return (
    <MessageRef
      className="inset-ring-0 w-96 max-w-full bg-transparent"
      size="compact"
    >
      <MessageRef.Content>
        {conversation === undefined ? (
          <span className="flex h-5 min-w-0 items-center gap-1.5 text-label leading-5">
            {speaker === null ? null : (
              <>
                <ChatAvatar size="xs" speaker={speaker} />
                <span className="truncate font-medium text-ink">
                  {speaker.name}
                </span>
              </>
            )}
            <span className="shrink-0 text-ink-faint">in</span>
            <span className="truncate font-medium text-ink-secondary">
              {message.channelName ?? "Slack"}
            </span>
            <time
              className="shrink-0 text-ink-faint text-xs leading-4"
              dateTime={message.sentAt.toISOString()}
            >
              {sharedMessageTime(message.sentAt, directory.now)}
            </time>
          </span>
        ) : (
          <MessageRef.Header
            conversation={conversation}
            openable={false}
            sentAt={message.sentAt}
            speaker={speaker}
          />
        )}
        <MessageRef.Body>
          <RichTextView content={message.content} />
        </MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );
}
