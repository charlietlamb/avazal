import { Button } from "@avazal/ui/components/button";
import { GoogleLogoIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { MailboxRow } from "@/components/settings/mailboxes/mailbox-row";
import { DkimSetupCards } from "@/components/settings/sending-health/dkim-setup-card";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import {
  mailboxesQuery,
  sendingHealthQuery,
} from "@/settings/settings-queries";
import { useConnectResult } from "@/settings/use-connect-result";
import { useMailboxActions } from "@/settings/use-mailbox-actions";

export function MailboxesSection() {
  const mailboxes = useQuery(mailboxesQuery);
  const health = useQuery(sendingHealthQuery);
  const { connect, disconnect } = useMailboxActions();
  useConnectResult();
  return (
    <SettingsSection
      actions={
        <Button onClick={connect} size="mail" variant="line">
          <GoogleLogoIcon />
          Connect Gmail
        </Button>
      }
      description="The mailboxes Avazal reads, sorts and drafts replies for."
      section="mailboxes"
    >
      <DkimSetupCards />
      <SettingsQueryState
        noun="your mailboxes"
        query={{
          data: health.isPending ? undefined : mailboxes.data,
          error: mailboxes.error,
          refetch: mailboxes.refetch,
        }}
        rows={1}
      >
        {(rows) =>
          rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[10px] border border-border border-dashed px-6 py-10 text-center">
              <p className="font-medium text-[13px] text-ink leading-5">
                No mailboxes yet
              </p>
              <p className="max-w-xs text-ink-muted text-xs leading-4">
                Connect Gmail and Avazal starts sorting the last 30 days.
              </p>
              <Button onClick={connect} size="mail" variant="brand">
                Connect Gmail
              </Button>
            </div>
          ) : (
            <SettingsList>
              {rows.map((mailbox) => (
                <MailboxRow
                  key={mailbox.id}
                  mailbox={mailbox}
                  onDisconnect={() =>
                    mailbox.connection
                      ? disconnect(mailbox.connection)
                      : Promise.resolve()
                  }
                  onReconnect={connect}
                />
              ))}
            </SettingsList>
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
