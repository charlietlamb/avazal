import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { PlusIcon } from "@/components/icons/app-icons";
import { startChatConnect } from "@/errors/show-error-toast";

export function RailConnectWorkspaceItem({
  provider,
}: {
  readonly provider: ChatProviderId;
}) {
  const { connectable, workspaceId } = useChatDirectory();
  if (workspaceId === null || !connectable.includes(provider)) {
    return null;
  }
  return (
    <DropdownMenuItem onClick={() => startChatConnect(provider)}>
      <PlusIcon />
      Connect another {PROVIDER_LABEL[provider]} workspace
    </DropdownMenuItem>
  );
}
