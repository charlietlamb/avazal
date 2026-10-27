import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@/components/mail/nav-icons";

export function NewTabButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      data-tab-new=""
      onClick={onClick}
      size="icon-sm"
      variant="titlebar"
    >
      <PlusIcon />
    </Button>
  );
}
