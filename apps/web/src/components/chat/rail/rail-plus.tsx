import type { ChatProviderId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { startChatConnect } from "@/errors/show-error-toast";

export function RailPlus({
  connectable,
  loading,
  provider,
  workspaceId,
}: {
  readonly connectable: boolean;
  readonly loading: boolean;
  readonly provider: ChatProviderId;
  readonly workspaceId: ChatWorkspaceId | null;
}) {
  if (!connectable) {
    return null;
  }
  if (workspaceId === null) {
    return <span aria-hidden className={cn("size-7", !loading && "hidden")} />;
  }
  return (
    <RailPlusButton
      label={`Connect another ${PROVIDER_LABEL[provider]} workspace`}
      onClick={() => startChatConnect(provider)}
    />
  );
}
