import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@/components/mail/nav-icons";

export function NewTabButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <Button
      aria-label="New tab"
      data-tab-new=""
      onClick={onClick}
      size="icon-sm"
      title="New tab (⌘T)"
      variant="titlebar"
    >
      <PlusIcon />
    </Button>
  );
}
