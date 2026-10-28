import { IconButton } from "@avazal/ui/components/icon-button";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { PlusSmallIcon } from "@/components/chat/surfaces/surface-icons";

export function AddBookmarkButton() {
  return (
    <IconButton
      aria-label="Add a bookmark"
      onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
      size="md"
      variant="quiet"
    >
      <PlusSmallIcon />
    </IconButton>
  );
}
