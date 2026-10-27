import type { ConnectedMailbox } from "@avazal/schema/mail-settings";
import { Badge } from "@avazal/ui/components/badge";
import { Button } from "@avazal/ui/components/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { List } from "@avazal/ui/components/list";
import { useState } from "react";
import { CapabilityRow } from "@/components/settings/mailboxes/capability-row";
import { SettingsLane } from "@/components/settings/settings-lane";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { MAILBOX_CAPABILITIES } from "@/settings/capability-row";
import { mailboxRowView } from "@/settings/mailbox-row";

const REIMPORTABLE = new Set(["Live", "Backfilling", "Degraded"]);

export function MailboxRow({
  mailbox,
  onDisconnect,
  onReconnect,
  onReimport,
}: {
  readonly mailbox: ConnectedMailbox;
  readonly onDisconnect: () => Promise<unknown>;
  readonly onReconnect: () => void;
  readonly onReimport: () => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reimporting, setReimporting] = useState(false);
  const view = mailboxRowView(mailbox);
  return (
    <>
      <List.Row>
        <ContactAvatar
          className="size-7.5"
          email={view.title}
          name=""
          owner
          size={24}
        />
        <List.Content>
          <List.Title>{view.title}</List.Title>
          {view.description ? (
            <List.Description>{view.description}</List.Description>
          ) : null}
        </List.Content>
        {view.canDisconnect ? (
          <SettingsLane kind="action">
            <span className="flex items-center gap-1.5">
              {REIMPORTABLE.has(mailbox.status) ? (
                <Button
                  disabled={reimporting}
                  onClick={async () => {
                    setReimporting(true);
                    await onReimport().finally(() => setReimporting(false));
                  }}
                  size="mail"
                  variant="line"
                >
                  {reimporting ? "Re-importing…" : "Re-import"}
                </Button>
              ) : null}
              <Button
                onClick={() => setConfirming(true)}
                size="mail"
                variant="line"
              >
                Disconnect
              </Button>
            </span>
          </SettingsLane>
        ) : null}
        <SettingsLane kind="status">
          {view.canReconnect ? (
            <Button onClick={onReconnect} size="mail" variant="brand">
              Reconnect
            </Button>
          ) : (
            <Badge variant="status">
              <Badge.Dot tone={view.status.tone} />
              {view.status.label}
            </Badge>
          )}
        </SettingsLane>
      </List.Row>
      {view.canDisconnect
        ? MAILBOX_CAPABILITIES.map((capability) => (
            <CapabilityRow
              accountId={mailbox.id}
              capability={capability}
              grant={mailbox.grants[capability]}
              key={capability}
            />
          ))
        : null}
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
