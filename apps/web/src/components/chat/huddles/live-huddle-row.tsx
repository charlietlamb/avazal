import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import {
  ListRow,
  RowActions,
  RowLane,
  RowText,
} from "@avazal/ui/components/list-row";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { durationLabel, liveLine } from "@/chat/huddle-text";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationLane } from "@/components/chat/conversation-lane";
import { HuddleFaces } from "@/components/chat/huddles/huddle-faces";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";

export function LiveHuddleRow({ entry }: { readonly entry: HuddleEntry }) {
  const { me, members, now } = useChatDirectory();
  return (
    <ListRow className="gap-3">
      <ConversationLane
        className="w-45"
        conversationId={entry.conversationId}
        mark={<HuddleIcon className="text-success" />}
        nameClassName="text-ink"
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <HuddleFaces memberIds={entry.memberIds} />
        <RowText>{liveLine(entry, me, members)}</RowText>
      </span>
      <RowLane className="w-22.5 font-medium text-success text-xs tabular-nums leading-4">
        {durationLabel(entry.startedAt, now)}
      </RowLane>
      <RowActions always className="w-74">
        <ChatLink
          className={buttonVariants({ size: "compact-sm", variant: "tab" })}
          to={{
            kind: "conversation",
            conversationId: entry.conversationId,
            threadId: entry.messageId,
          }}
        >
          Open thread
        </ChatLink>
        {entry.join === null ? null : (
          <a
            className="flex h-6 shrink-0 items-center rounded-sm bg-brand px-2 font-medium text-primary-foreground text-xs leading-4 outline-none hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring/30"
            href={entry.join.webUrl}
            rel="noreferrer"
            target="_blank"
          >
            Join ↗
          </a>
        )}
      </RowActions>
    </ListRow>
  );
}
