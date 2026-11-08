import type { HuddleEntry } from "@avazal/schema/chat/surfaces";
import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { durationLabel, liveLine } from "@/chat/messages/huddle-text";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationLane } from "@/components/chat/conversation/conversation-lane";
import { HuddleFaces } from "@/components/chat/huddles/huddle-faces";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderAnchor } from "@/components/chat/surfaces/provider-anchor";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";

export function LiveHuddleRow({ entry }: { readonly entry: HuddleEntry }) {
  const { me, members, now } = useChatDirectory();
  return (
    <List.Row className="gap-3">
      <ConversationLane
        className="w-45"
        conversationId={entry.conversationId}
        mark={<HuddleIcon className="text-success" />}
        nameClassName="text-ink"
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <HuddleFaces memberIds={entry.memberIds} />
        <List.Text>{liveLine(entry, me, members)}</List.Text>
      </span>
      <List.Lane className="w-22.5 font-medium text-success text-xs tabular-nums leading-4">
        {durationLabel(entry.startedAt, now)}
      </List.Lane>
      <List.Actions className="w-74" reveal="always">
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
          <ProviderAnchor
            className={cn(
              "flex h-6 shrink-0 items-center rounded-sm bg-brand px-2 font-medium text-primary-foreground text-xs leading-4 outline-none hover:bg-brand/90",
              FOCUS_RING
            )}
            link={entry.join}
          >
            Join ↗
          </ProviderAnchor>
        )}
      </List.Actions>
    </List.Row>
  );
}
