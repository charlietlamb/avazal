import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { PlusIcon } from "@/components/icons/app-icons";

export function NewTabButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <IconButton
      aria-label="New tab"
      data-tab-new=""
      look="titlebar"
      onClick={onClick}
      title="New tab (⌘T)"
    >
      <PlusIcon />
    </IconButton>
  );
}
