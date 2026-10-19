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

export const statusView = (status: string) => STATUS_VIEWS[status];
