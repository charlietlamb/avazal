import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import { Button } from "@avazal/ui/components/button";
import { memberSpeaker } from "@/chat/chat-directory";
import { liveLine } from "@/chat/huddle-text";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { HuddlePlace } from "@/components/chat/huddles/huddle-place";
import { LINE_BUTTON } from "@/components/chat/surfaces/provider-link";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";

const MAX_FACES = 3;

export function LiveHuddleCard({ entry }: { readonly entry: HuddleEntry }) {
  const { capabilities, members, now } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  return (
    <div className="flex h-13 shrink-0 items-center gap-2.5 rounded-lg px-3 ring-1 ring-border ring-inset">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-chip">
        <HuddleIcon className="text-success" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1">
          <span className="shrink-0 font-medium text-ink text-label leading-4.5">
            Huddle in
          </span>
          <HuddlePlace
            conversationId={entry.conversationId}
            iconClassName="text-ink-muted"
          />
        </span>
        <span className="truncate text-ink-faint text-xs">
          {liveLine(entry, now)}
        </span>
      </span>
      <span className="flex shrink-0 -space-x-1">
        {entry.memberIds.slice(0, MAX_FACES).map((memberId) => (
          <ChatAvatar
            className="ring-2 ring-panel"
            key={memberId}
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
      </span>
      <Button
        nativeButton={false}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: entry.conversationId,
              threadId: entry.messageId,
            }}
          />
        }
        size="mail-sm"
        variant="line"
      >
        Open thread
      </Button>
      {entry.join === null || label === null ? null : (
        <>
          <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
            Open in {label}
          </span>
          <a
            className={LINE_BUTTON}
            href={entry.join.webUrl}
            rel="noreferrer"
            target="_blank"
          >
            Join ↗
          </a>
        </>
      )}
    </div>
  );
}
