import { plainText } from "@avazal/schema/chat-rich-text";
import type { ChatDraft } from "@avazal/schema/chat-saved";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { shortcodeText } from "@/chat/emoji";
import { draftAge } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TrashIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ListEmpty } from "@/components/chat/drafts/list-empty";
import { ListHeading } from "@/components/chat/drafts/list-heading";
import { ListNote } from "@/components/chat/drafts/list-note";
import {
  ROW_ACTION,
  ROW_ICON_ACTION,
  SavedRow,
} from "@/components/chat/drafts/saved-row";

export function DraftsList({
  drafts,
  onDelete,
}: {
  readonly drafts: readonly ChatDraft[];
  readonly onDelete: (draft: ChatDraft) => void;
}) {
  const { now } = useChatDirectory();
  const timeZone = browserTimeZone();
  return (
    <>
      {drafts.length === 0 ? (
        <ListEmpty
          description="Start typing in any conversation and Avazal keeps the draft here."
          title="No drafts"
        />
      ) : (
        <>
          <ListHeading>Drafts</ListHeading>
          {drafts.map((draft) => (
            <SavedRow
              actions={
                <>
                  <ChatLink
                    className={ROW_ACTION}
                    to={{
                      kind: "conversation",
                      conversationId: draft.conversationId,
                      threadId: draft.threadRootId,
                    }}
                  >
                    Open
                  </ChatLink>
                  <button
                    aria-label="Delete draft"
                    className={ROW_ICON_ACTION}
                    onClick={() => onDelete(draft)}
                    type="button"
                  >
                    <TrashIcon />
                  </button>
                </>
              }
              conversationId={draft.conversationId}
              key={`${draft.conversationId}:${draft.threadRootId ?? ""}`}
              text={shortcodeText(plainText(draft.content))}
              time={draftAge(draft.updatedAt, now, timeZone)}
            />
          ))}
        </>
      )}
      <ListNote
        trailing={
          <span className="text-2xs text-ink-subtle">Only in Avazal</span>
        }
      >
        Drafts are saved to your Avazal account. Drafts started outside Avazal
        don't appear here.
      </ListNote>
    </>
  );
}
