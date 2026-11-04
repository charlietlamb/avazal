import type { BookmarkRequest } from "@avazal/schema/chat-surfaces";
import {
  type BookmarkDialog as DialogState,
  setSurfacesUi,
} from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { BookmarkForm } from "@/components/chat/tabs/bookmark-form";

const close = () => setSurfacesUi({ bookmarkDialog: null });

export function BookmarkDialog({
  dialog,
  onSave,
}: {
  readonly dialog: DialogState;
  readonly onSave: (request: BookmarkRequest) => void;
}) {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  return (
    <ChatDialog
      description={
        label === null
          ? "Pinned in the bar under the channel name."
          : `Pinned in the bar under the channel name, in ${label} too.`
      }
      onClose={close}
      open
      title={dialog.kind === "add" ? "Add a bookmark" : "Edit bookmark"}
      width="form"
    >
      <BookmarkForm dialog={dialog} onClose={close} onSave={onSave} />
    </ChatDialog>
  );
}
