import type { ReactNode } from "react";
import { MESSAGE_MENU_NOTE } from "@/components/chat/message-menu/message-menu-styles";

export function MessageMenuNote({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <span className={MESSAGE_MENU_NOTE}>{children}</span>;
}
