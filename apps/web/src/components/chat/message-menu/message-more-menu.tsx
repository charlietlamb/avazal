import { DropdownMenuSeparator } from "@avazal/ui/components/dropdown-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenu } from "@/components/chat/message-menu";

export function MessageMoreMenu() {
  const { meta } = useMessage();
  const linkOut = useChatDirectory().capabilities?.linkOut ?? null;
  return (
    <MessageMenu>
      <MessageMenu.MarkUnread />
      <MessageMenu.Remind />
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
