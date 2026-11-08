import type { ConnectedMailbox } from "@avazal/schema/mail/settings";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { MailboxRow } from "@/components/settings/mailboxes/mailbox-row";
import { DkimSetupCards } from "@/components/settings/sending-health/dkim-setup-card";
import { connectToast, permissionToast } from "@/errors/connect-copy";
import { startGmailConnect } from "@/errors/show-error-toast";
import {
  mailboxesQuery,
  sendingHealthQuery,
} from "@/settings/api/settings-queries";
import { PLACEHOLDER_MAILBOX } from "@/settings/mailboxes/mailbox-row";
import {
  type ConnectFailure,
  useConnectResultToast,
} from "@/settings/mailboxes/use-connect-result-toast";
import {
  useMailboxActions,
  useReimporting,
} from "@/settings/mailboxes/use-mailbox-actions";

function MailboxesCard({
  mailboxes,
  onConnect,
  onDisconnect,
  onReimport,
  reimporting,
}: {
  readonly mailboxes: readonly ConnectedMailbox[];
  readonly onConnect: () => void;
  readonly onDisconnect: (mailbox: ConnectedMailbox) => Promise<unknown>;
  readonly onReimport: (mailbox: ConnectedMailbox) => void;
  readonly reimporting: ReadonlySet<string>;
}) {
  return (
    <SettingsCard title="Mailboxes" trailing={`${mailboxes.length} connected`}>
      {mailboxes.map((mailbox) => (
        <MailboxRow
          key={mailbox.id}
          mailbox={mailbox}
          onDisconnect={() => onDisconnect(mailbox)}
          onReconnect={onConnect}
          onReimport={() => onReimport(mailbox)}
          reimporting={reimporting.has(mailbox.id)}
        />
      ))}
    </SettingsCard>
  );
}

const connectResultToast = ({ capability, error }: ConnectFailure) =>
  capability ? permissionToast(error, capability) : connectToast(error);

const NOOP = () => undefined;
const RESOLVED = () => Promise.resolve();
const PLACEHOLDER = [PLACEHOLDER_MAILBOX];
const NONE: ReadonlySet<string> = new Set();

export function MailboxesSection() {
  const mailboxes = useQuery(mailboxesQuery);
  const health = useQuery(sendingHealthQuery);
  const { connect, disconnect, reimport } = useMailboxActions();
  const reimporting = useReimporting();
  useConnectResultToast(
    "/_authed/settings/mailboxes",
    connectResultToast,
    startGmailConnect
  );
  return (
    <SettingsSection
      actions={
        <Button onClick={connect} size="mail" variant="line">
          <PlusIcon className="size-3" />
          Connect Gmail
        </Button>
      }
      description="The mailboxes Avazal reads, sorts and drafts replies for. Your messages are encrypted with a key only Avazal's servers can use. Disconnecting deletes the key."
      section="mailboxes"
    >
      <DkimSetupCards />
      <SettingsQueryState
        noun="your mailboxes"
        placeholder={
          <MailboxesCard
            mailboxes={PLACEHOLDER}
            onConnect={NOOP}
            onDisconnect={RESOLVED}
            onReimport={NOOP}
            reimporting={NONE}
          />
        }
        query={{
          data: health.isPending ? undefined : mailboxes.data,
          error: mailboxes.error,
          refetch: mailboxes.refetch,
        }}
      >
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState variant="boxed">
              <EmptyState.Content>
                <EmptyState.Title>No mailboxes yet</EmptyState.Title>
                <EmptyState.Description>
                  Connect Gmail and Avazal starts sorting the last 30 days.
                </EmptyState.Description>
              </EmptyState.Content>
              <EmptyState.Actions>
                <Button onClick={connect} size="mail" variant="brand">
                  Connect Gmail
                </Button>
              </EmptyState.Actions>
            </EmptyState>
          ) : (
            <MailboxesCard
              mailboxes={rows}
              onConnect={connect}
              onDisconnect={(mailbox) =>
                mailbox.connection
                  ? disconnect(mailbox.connection)
                  : Promise.resolve()
              }
              onReimport={(mailbox) => reimport(mailbox.id)}
              reimporting={reimporting}
            />
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
