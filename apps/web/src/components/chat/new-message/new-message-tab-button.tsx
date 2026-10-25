import { Button } from "@avazal/ui/components/button";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { PlusIcon } from "@/components/mail/nav-icons";

export function NewMessageTabButton() {
  return (
    <Button
      aria-label="New message"
      className="shrink-0 text-ink-faint"
      data-tab-new=""
      onClick={openNewMessage}
      size="mail-icon"
      variant="ghost"
    >
      <PlusIcon />
    </Button>
  );
}
