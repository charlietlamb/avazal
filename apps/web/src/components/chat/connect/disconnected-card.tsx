import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { useWorkspaceActions } from "@/chat/workspace/use-workspace-actions";
import { ChatArt } from "@/components/shell/empty-art";
import { startChatConnect } from "@/errors/show-error-toast";

export function DisconnectedCard({
  connection,
}: {
  readonly connection: WorkspaceConnection;
}) {
  const { disconnect, disconnecting } = useWorkspaceActions();
  const { workspace } = connection;
  const label = PROVIDER_LABEL[workspace.provider];
  const reconnect = () => startChatConnect(workspace.provider);
  useShortcut("enter", { meta: true, onTrigger: reconnect });
  return (
    <EmptyState data-design="disconnected-card" variant="connect">
      <EmptyState.Icon>
        <ChatArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>{`${label} is disconnected`}</EmptyState.Title>
      </EmptyState.Content>
      <EmptyState.Actions>
        <Button
          className="h-8 rounded-md px-3 font-medium"
          onClick={reconnect}
          size="mail"
          variant="brand"
        >
          Reconnect
        </Button>
        <Button
          className="h-8 rounded-md px-3 font-medium text-ink"
          disabled={disconnecting}
          onClick={() => disconnect(connection.account.id)}
          size="mail"
          variant="line"
        >
          Remove workspace
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
}
