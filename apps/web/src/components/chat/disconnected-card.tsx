import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { connectChat } from "@/chat/connect-chat";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useWorkspaceActions } from "@/chat/use-workspace-actions";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
import { StateCard } from "@/components/chat/state-card";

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
  return (
    <StateCard
      description={`Access to ${workspace.name} was revoked. Channels and DMs stop updating until you reconnect.`}
      leading={
        <span className="flex size-9 items-center justify-center rounded-md bg-chip text-ink-secondary">
          <UnpluggedIcon />
        </span>
      }
      title={`${label} is disconnected`}
    >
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
          onClick={() => connectChat(workspace.provider).catch(() => undefined)}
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
    </StateCard>
  );
}
