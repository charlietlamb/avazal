import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";

export function useEscapeToMarkRead(onMarkRead: (() => void) | null) {
  useKeymap(
    (event) => {
      if (onMarkRead === null || event.key !== "Escape") {
        return false;
      }
      onMarkRead();
      return true;
    },
    { ignore: chatKeyBlocked }
  );
}
