import { plainText } from "@avazal/schema/chat-rich-text";
import type { ChatDraft } from "@avazal/schema/chat-saved";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { List } from "@avazal/ui/components/list";
import type { ChatView } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";
import { draftAge } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TrashIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { SavedRow } from "@/components/chat/drafts/saved-row";
import {
  ROW_BUTTON,
  ROW_ICON_BUTTON,
} from "@/components/chat/row-button-styles";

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
            <>
              <ChatLink className={ROW_BUTTON} to={draftView(draft)}>
                Open
              </ChatLink>
              <button
                aria-label="Delete draft"
                className={ROW_ICON_BUTTON}
                onClick={() => onDelete(draft)}
                type="button"
              >
                <TrashIcon />
              </button>
            </>
          }
          conversationId={draft.conversationId}
          key={`${draft.conversationId}:${draft.threadRootId ?? ""}`}
          overlay={
            <List.RowLink
              aria-label="Open draft"
              render={<ChatLink to={draftView(draft)} />}
            />
          }
          text={shortcodeText(plainText(draft.content))}
          time={draftAge(draft.updatedAt, now, timeZone)}
        />
      ))}
    </List>
  );
}
