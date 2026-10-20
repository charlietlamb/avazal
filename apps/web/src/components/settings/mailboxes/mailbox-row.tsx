import type { ConnectedMailbox } from "@avazal/schema/mail-settings";
import { Button } from "@avazal/ui/components/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { useState } from "react";
import { SettingsRow } from "@/components/settings/settings-row";
import { mailboxRowView } from "@/settings/mailbox-row";

export function MailboxRow({
  mailbox,
  onDisconnect,
  onReconnect,
}: {
  readonly mailbox: ConnectedMailbox;
  readonly onDisconnect: () => Promise<unknown>;
  readonly onReconnect: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const view = mailboxRowView(mailbox);
  return (
    <>
      <SettingsRow
        action={
          view.canDisconnect ? (
            <Button
              onClick={() => setConfirming(true)}
              size="mail"
              variant="line"
            >
              Disconnect
            </Button>
          ) : null
        }
        description={view.description}
        status={
          view.canReconnect ? (
            <Button onClick={onReconnect} size="mail" variant="brand">
              Reconnect
            </Button>
          ) : (
            <StatusPill tone={view.status.tone}>{view.status.label}</StatusPill>
          )
        }
        title={view.title}
      />
      <ConfirmDialog
        confirmLabel="Disconnect"
        description="Avazal stops syncing this mailbox and removes its threads from your inbox. Your Gmail account is untouched."
        destructive
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          await onDisconnect();
        }}
        open={confirming}
        title={`Disconnect ${view.title}?`}
      />
    </>
  );
}
