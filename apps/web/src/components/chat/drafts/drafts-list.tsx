import { plainText } from "@avazal/schema/chat-rich-text";
import type { ChatDraft } from "@avazal/schema/chat-saved";
import { shortcodeText } from "@avazal/schema/emoji-text";
import { List } from "@avazal/ui/components/list";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import type { ChatView } from "@/chat/chat-view";
import { draftAge } from "@/chat/saved-time";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TrashIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { SavedRow } from "@/components/chat/drafts/saved-row";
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
            <>
              <ChatLink
                className={buttonVariants({
                  size: "compact-sm",
                  variant: "tab",
                })}
                to={draftView(draft)}
              >
                Open
              </ChatLink>
              <button
                aria-label="Delete draft"
                className={iconButtonVariants({ size: "sm" })}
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
