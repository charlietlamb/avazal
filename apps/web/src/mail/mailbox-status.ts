import type { InboxMailbox } from "@avazal/schema/mail";

interface MailboxStatusView {
  readonly label: string;
  readonly needsReconnect: boolean;
}

const STATUS_VIEWS: Record<string, MailboxStatusView | undefined> = {
  Live: { label: "Up to date", needsReconnect: false },
  Connecting: { label: "Connecting", needsReconnect: false },
  Backfilling: { label: "Importing the last 30 days", needsReconnect: false },
  Degraded: { label: "Sync delayed", needsReconnect: false },
  ReauthRequired: { label: "Reconnect needed", needsReconnect: true },
};

const SEVERITY = ["ReauthRequired", "Degraded", "Backfilling", "Connecting"];

export const statusView = (status: string) => STATUS_VIEWS[status];

export const syncLabel = (mailboxes: readonly InboxMailbox[]) => {
  if (mailboxes.length === 0) {
    return "Not connected";
  }
  const worst = SEVERITY.find((status) =>
    mailboxes.some((mailbox) => mailbox.status === status)
  );
  return (worst && STATUS_VIEWS[worst]?.label) ?? "Synced just now";
};
