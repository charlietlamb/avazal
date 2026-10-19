import type { ConnectedMailbox } from "@avazal/schema/mail-settings";
import { Button } from "@avazal/ui/components/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useState } from "react";
import { MailboxStatusDot } from "@/components/settings/mailboxes/mailbox-status-dot";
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
    <SettingsRow
      description={view.description}
      leading={<MailboxStatusDot tone={view.tone} />}
      title={view.title}
    >
      <div className="flex items-center gap-2">
        {view.canReconnect ? (
          <Button onClick={onReconnect} size="mail" variant="brand">
            Reconnect
          </Button>
        ) : null}
        {view.canDisconnect ? (
          <Button
            onClick={() => setConfirming(true)}
            size="mail"
            variant="line"
          >
            Disconnect
          </Button>
        ) : null}
      </div>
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
    </SettingsRow>
  );
}
