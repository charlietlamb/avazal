import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import { Link } from "@tanstack/react-router";
import { panelSearch, patchChatSearch } from "@/chat/chat-view";
import { durationLabel, huddleDay, participantsLine } from "@/chat/huddle-text";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HuddlePlace } from "@/components/chat/huddles/huddle-place";
import {
  FileOutlineIcon,
  HuddleIcon,
} from "@/components/chat/surfaces/surface-icons";

export function RecentHuddleRow({ entry }: { readonly entry: HuddleEntry }) {
  const { me, members, now } = useChatDirectory();
  const notesFileId = entry.notesFileId;
  return (
    <div className="flex h-11 shrink-0 items-center gap-2.5 rounded-md px-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-chip">
        <HuddleIcon className="text-ink-faint" />
      </span>
      <HuddlePlace
        className="w-50 shrink-0"
        conversationId={entry.conversationId}
        iconClassName="text-ink-subtle"
      />
      <span className="min-w-0 flex-1 truncate text-ink-muted text-label leading-4.5">
        {participantsLine(entry.memberIds, me, members)}
      </span>
      <span className="w-20 shrink-0 text-ink-muted text-xs tabular-nums">
        {durationLabel(entry.startedAt, entry.endedAt ?? now)}
      </span>
      <span className="flex w-37.5 shrink-0 items-center">
        {notesFileId === null ? (
          <span className="pl-4.5 text-ink-subtle text-xs">No notes</span>
        ) : (
          <Link
            className="flex items-center gap-1.5 rounded-sm font-medium text-ink-body text-xs outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3 [&_svg]:text-ink-muted"
            onClick={() =>
              setSurfacesUi({ filter: "all", selectedFile: notesFileId })
            }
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
      </span>
      <span className="w-17.5 shrink-0 truncate text-right text-ink-subtle text-xs tabular-nums">
        {huddleDay(entry.startedAt, now)}
      </span>
    </div>
  );
}
