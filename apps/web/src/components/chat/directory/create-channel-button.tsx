import { Pill } from "@avazal/ui/components/pill/pill";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { useChatDirectory } from "@/components/chat/chat-context";

export function DirectoryCreateChannelButton() {
  const { workspaceId } = useChatDirectory();
  if (workspaceId === null) {
    return null;
  }
  return (
    <Pill
      onClick={() => openChannelDialog({ kind: "create" })}
      render={<button type="button" />}
      variant="action"
    >
      Create channel
    </Pill>
  );
}
