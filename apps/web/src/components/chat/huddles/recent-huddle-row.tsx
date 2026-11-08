import type { HuddleEntry } from "@avazal/schema/chat/surfaces";
import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  durationLabel,
  huddleDay,
  participantsLine,
} from "@/chat/messages/huddle-text";
import {
  panelSearch,
  patchChatSearch,
} from "@/chat/search/chat-search-patches";
import { setSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationLane } from "@/components/chat/conversation/conversation-lane";
import { HuddleFaces } from "@/components/chat/huddles/huddle-faces";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function RecentHuddleRow({ entry }: { readonly entry: HuddleEntry }) {
  const { me, members, now } = useChatDirectory();
  const notesFileId = entry.notesFileId;
  return (
    <List.Row className="gap-3">
      <List.RowLink
        aria-label="Open huddle thread"
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: entry.conversationId,
              threadId: entry.messageId,
            }}
          />
        }
      />
      <ConversationLane
        className="w-45"
        conversationId={entry.conversationId}
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <HuddleFaces memberIds={entry.memberIds} />
        <List.Text>{participantsLine(entry.memberIds, me, members)}</List.Text>
      </span>
      <List.Lane className="w-22.5 text-ink-subtle text-xs tabular-nums leading-4">
        {durationLabel(entry.startedAt, entry.endedAt ?? now)}
      </List.Lane>
      <List.Lane className="w-30">
        {notesFileId === null ? (
          <span className="text-ink-subtle text-xs leading-4">No notes</span>
        ) : (
          <Link
            className={cn(
              "relative z-10 flex items-center gap-1.5 rounded-sm font-medium text-ink-body text-xs leading-4 outline-none hover:text-ink",
              FOCUS_RING,
              "[&_svg]:size-3 [&_svg]:text-ink-muted"
            )}
            onClick={() => setSurfacesUi({ selectedFile: notesFileId })}
            search={(prev) =>
              panelSearch({ kind: "files" })(
                patchChatSearch({
                  kind: "conversation",
                  conversationId: entry.conversationId,
                  threadId: null,
                })(prev)
              )
            }
            to="."
          >
            <FileOutlineIcon />
            Huddle notes
          </Link>
        )}
      </List.Lane>
      <List.Meta className="w-41">{huddleDay(entry.startedAt, now)}</List.Meta>
    </List.Row>
  );
}
