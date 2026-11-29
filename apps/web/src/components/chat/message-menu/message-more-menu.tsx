import type { ReactNode } from "react";
import { MessageMenu } from "@/components/chat/message/message-menu";
import { MessageMenuItems } from "@/components/chat/message-menu/message-menu-items";

export function MessageMoreMenu({
  children,
}: {
  readonly children?: ReactNode;
}) {
  return (
    <MessageMenu>
      <MessageMenuItems>{children}</MessageMenuItems>
    </MessageMenu>
  );
}
