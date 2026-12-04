import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { BellIcon, BellOffIcon } from "@/components/chat/chat-icons";

export function HeaderBell({
  className,
  muted,
}: {
  readonly className: string;
  readonly muted: boolean;
}) {
  return (
    <Link
      aria-label={muted ? "Notifications, muted" : "Notifications"}
      className={cn(className, muted && "bg-alpha-4 text-ink-secondary")}
      to="/w/settings/notifications"
    >
      {muted ? <BellOffIcon /> : <BellIcon />}
    </Link>
  );
}
