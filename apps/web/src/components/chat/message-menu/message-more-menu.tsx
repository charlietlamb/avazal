import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenu } from "@/components/chat/message/message-menu";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageMoreMenu({
  children,
}: {
  readonly children?: ReactNode;
}) {
  const { meta } = useMessage();
  const linkOut = useChatDirectory().capabilities?.linkOut ?? null;
  return (
    <MessageMenu>
      {children}
      <MessageMenu.MarkUnread />
      <MessageMenu.Remind />
      <MessageMenu.SendToAgent />
      <MessageMenu.CreateItem />

      <MessageMenu.CopyLink />
      <MessageMenu.CopyText />
      <MessageMenu.Pin />
      {linkOut === null ? null : (
        <>
          <DropdownMenuSeparator />
          <MessageMenu.OpenInProvider label={linkOut.label} />
        </>
      )}
      {meta.own ? (
        <>
          <DropdownMenuSeparator />
          <MessageMenu.Edit />
          <MessageMenu.Delete />
        </>
      ) : null}
    </MessageMenu>
  );
}
