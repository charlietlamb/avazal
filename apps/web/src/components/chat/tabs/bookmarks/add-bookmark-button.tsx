import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { PlusIcon } from "@phosphor-icons/react";
import { setSurfacesUi } from "@/chat/surfaces/surfaces-ui";

export function AddBookmarkButton() {
  return (
    <IconButton
      aria-label="Add a bookmark"
      onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
      size="md"
      variant="quiet"
    >
      <PlusIcon aria-hidden="true" weight="bold" />
    </IconButton>
  );
}
