import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import type { ChatDraft } from "@avazal/schema/chat/messages/saved";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { List } from "@avazal/ui/components/list/list";
import { draftAge } from "@/chat/saved/saved-time";
import type { ChatView } from "@/chat/view/chat-view";
import { TrashIcon } from "@/components/chat/chat-icons";
import { SavedRow } from "@/components/chat/drafts/saved-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { browserTimeZone } from "@/lib/browser-time-zone";

const draftView = (draft: ChatDraft): ChatView => ({
  kind: "conversation",
  conversationId: draft.conversationId,
  threadId: draft.threadRootId,
});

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
    <List>
      {drafts.map((draft) => (
        <SavedRow
          actions={
            <IconButton
              aria-label="Delete draft"
              onClick={() => onDelete(draft)}
              size="sm"
              type="button"
            >
              <TrashIcon />
            </IconButton>
          }
          conversationId={draft.conversationId}
          key={`${draft.conversationId}:${draft.threadRootId ?? ""}`}
          link={{ label: "Open draft", to: draftView(draft) }}
          text={displayText(draft.content)}
          time={draftAge(draft.updatedAt, now, timeZone)}
        />
      ))}
    </List>
  );
}
