import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@/components/mail/nav-icons";
import { TITLEBAR_BUTTON } from "@/components/tabs/tab-styles";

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
      className={TITLEBAR_BUTTON}
      data-tab-new=""
      onClick={onClick}
      size="icon-sm"
      variant="ghost"
    >
      <PlusIcon />
    </Button>
  );
}
