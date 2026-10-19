import type { InboxMailbox } from "@avazal/schema/mail";

export type SyncTone = "quiet" | "progress" | "warning" | "error";

export interface SyncStatus {
  readonly label: string;
  readonly needsReconnect: boolean;
  readonly tone: SyncTone;
}

const BY_SEVERITY: readonly (readonly [string, SyncStatus])[] = [
  [
    "ReauthRequired",
    { label: "Gmail needs reconnecting", needsReconnect: true, tone: "error" },
  ],
  [
    "Degraded",
    { label: "Sync delayed", needsReconnect: false, tone: "warning" },
  ],
  [
    "Backfilling",
    {
      label: "Importing the last 30 days",
      needsReconnect: false,
      tone: "progress",
    },
  ],
  [
    "Connecting",
    { label: "Connecting Gmail", needsReconnect: false, tone: "quiet" },
  ],
];

export const syncStatus = (
  mailboxes: readonly InboxMailbox[]
): SyncStatus | null =>
  BY_SEVERITY.find(([status]) =>
    mailboxes.some((mailbox) => mailbox.status === status)
  )?.[1] ?? null;
