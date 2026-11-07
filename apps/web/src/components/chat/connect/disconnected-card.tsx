import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { useWorkspaceActions } from "@/chat/workspace/use-workspace-actions";
import { ChatArt } from "@/components/shell/empty-art";
import { startChatConnect } from "@/errors/show-error-toast";

const NOTES = [
  "You can still read what's already here.",
  "Sending, reacting and approvals are paused.",
  "Drafts you wrote stay saved and send after you reconnect.",
] as const;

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
        <EmptyState.Description>
          {`Access to ${workspace.name} was revoked. Channels and DMs stop updating until you reconnect.`}
        </EmptyState.Description>
      </EmptyState.Content>
      <ul className="flex flex-col gap-1 text-label leading-5">
        {NOTES.map((note) => (
          <li className="flex gap-2" key={note}>
            <span aria-hidden className="text-ink-faint">
              ·
            </span>
            <span className="text-ink-muted">{note}</span>
          </li>
        ))}
      </ul>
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
