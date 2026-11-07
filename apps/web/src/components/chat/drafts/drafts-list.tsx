import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { ChatDraft } from "@avazal/schema/chat/messages/saved";
import { List } from "@avazal/ui/components/list/list";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { draftAge } from "@/chat/saved/saved-time";
import type { ChatView } from "@/chat/view/chat-view";
import { TrashIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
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
