import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { useCallback } from "react";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useWorkspaceActions } from "@/chat/use-workspace-actions";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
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
  const mod = useMetaKeyLabel();
  const { disconnect, disconnecting } = useWorkspaceActions();
  const { workspace } = connection;
  const label = PROVIDER_LABEL[workspace.provider];
  const reconnect = useCallback(
    () => startChatConnect(workspace.provider),
    [workspace.provider]
  );
  useShortcut("enter", { meta: true, onTrigger: reconnect });
  return (
    <EmptyState variant="card">
      <EmptyState.Header>
        <EmptyState.Icon>
          <span className="flex size-9 items-center justify-center rounded-md bg-chip text-ink-secondary">
            <UnpluggedIcon />
          </span>
        </EmptyState.Icon>
        <EmptyState.Content>
          <div className="flex items-baseline justify-between gap-3">
            <EmptyState.Title>{`${label} is disconnected`}</EmptyState.Title>
          </div>
          <EmptyState.Description>
            {`Access to ${workspace.name} was revoked. Channels and DMs stop updating until you reconnect.`}
          </EmptyState.Description>
        </EmptyState.Content>
      </EmptyState.Header>
      <ul className="flex flex-col gap-2 rounded-md p-3 ring-1 ring-border ring-inset">
        {NOTES.map((note) => (
          <li className="flex gap-2 text-xs" key={note}>
            <span className="text-ink-subtle">•</span>
            <span className="text-ink-muted">{note}</span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          className="h-8 flex-1 gap-2"
          onClick={reconnect}
          size="mail"
          variant="brand"
        >
          Reconnect
          <span className="font-medium text-2xs text-brand-key-foreground">
            {mod}↵
          </span>
        </Button>
        <Button
          className="h-8"
          disabled={disconnecting}
          onClick={() => disconnect(connection.account.id)}
          size="mail"
          variant="line"
        >
          Remove workspace
        </Button>
      </div>
      <p className="text-ink-faint text-xs">
        Removing deletes {workspace.name}'s messages and files from Avazal.
      </p>
    </EmptyState>
  );
}
