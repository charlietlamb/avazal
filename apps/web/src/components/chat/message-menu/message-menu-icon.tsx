import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MESSAGE_MENU_ICON } from "@/components/chat/message-menu/message-menu-styles";

export function MessageMenuIcon({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return <span className={cn(MESSAGE_MENU_ICON, className)}>{children}</span>;
}
