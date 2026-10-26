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
      className="shrink-0 text-ink-faint"
      data-tab-new=""
      onClick={onClick}
      size="mail-icon"
      variant="ghost"
    >
      <PlusIcon />
    </Button>
  );
}
