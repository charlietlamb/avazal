import type { BookmarkRequest } from "@avazal/schema/chat/surfaces";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import {
  type BookmarkDialog as DialogState,
  setSurfacesUi,
} from "@/chat/surfaces/surfaces-ui";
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
    <DialogPanel
      description={
        label === null
          ? "Pinned in the bar under the channel name."
          : `Pinned in the bar under the channel name, in ${label} too.`
      }
      onClose={close}
      title={dialog.kind === "add" ? "Add a bookmark" : "Edit bookmark"}
      width="form"
    >
      <BookmarkForm dialog={dialog} onClose={close} onSave={onSave} />
    </DialogPanel>
  );
}
