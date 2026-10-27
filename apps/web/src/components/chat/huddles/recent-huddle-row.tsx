import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import {
  ListRow,
  RowLane,
  RowMeta,
  RowText,
} from "@avazal/ui/components/list-row";
import { Link } from "@tanstack/react-router";
import { panelSearch, patchChatSearch } from "@/chat/chat-view";
import { durationLabel, huddleDay, participantsLine } from "@/chat/huddle-text";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationLane } from "@/components/chat/conversation-lane";
import { RowLink } from "@/components/chat/home/row-link";
import { HuddleFaces } from "@/components/chat/huddles/huddle-faces";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function RecentHuddleRow({ entry }: { readonly entry: HuddleEntry }) {
  const { me, members, now } = useChatDirectory();
  const notesFileId = entry.notesFileId;
  return (
    <ListRow className="gap-3">
      <RowLink
        label="Open huddle thread"
        to={{
          kind: "conversation",
          conversationId: entry.conversationId,
          threadId: entry.messageId,
        }}
      />
      <ConversationLane
        className="w-45"
        conversationId={entry.conversationId}
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <HuddleFaces memberIds={entry.memberIds} />
        <RowText>{participantsLine(entry.memberIds, me, members)}</RowText>
      </span>
      <RowLane className="w-22.5 text-ink-subtle text-xs tabular-nums leading-4">
        {durationLabel(entry.startedAt, entry.endedAt ?? now)}
      </RowLane>
      <RowLane className="w-30">
        {notesFileId === null ? (
          <span className="text-ink-subtle text-xs leading-4">No notes</span>
        ) : (
          <Link
            className="relative z-10 flex items-center gap-1.5 rounded-sm font-medium text-ink-body text-xs leading-4 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3 [&_svg]:text-ink-muted"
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
      </RowLane>
      <RowMeta className="w-41">{huddleDay(entry.startedAt, now)}</RowMeta>
    </ListRow>
  );
}
