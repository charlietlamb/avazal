import type { BookmarkRequest } from "@avazal/schema/chat/surfaces";
import {
  type BookmarkDialog as DialogState,
  setSurfacesUi,
} from "@/chat/surfaces/surfaces-ui";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { useServiceLabel } from "@/components/chat/shell/chat-context";
import { BookmarkForm } from "@/components/chat/tabs/bookmarks/bookmark-form";

const close = () => setSurfacesUi({ bookmarkDialog: null });

export function BookmarkDialog({
  dialog,
  onSave,
}: {
  readonly dialog: DialogState;
  readonly onSave: (request: BookmarkRequest) => void;
}) {
  const label = useServiceLabel();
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
