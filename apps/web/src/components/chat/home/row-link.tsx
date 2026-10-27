import type { ChatView } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

export function RowLink({
  label,
  onClick,
  to,
}: {
  readonly label: string;
  readonly onClick?: () => void;
  readonly to: ChatView;
}) {
  return (
    <ChatLink
      aria-label={label}
      className="absolute inset-0 rounded-md outline-none focus-visible:ring-1 focus-visible:ring-tab-edge focus-visible:ring-inset"
      data-row-link=""
      onClick={onClick}
      to={to}
    />
  );
}
