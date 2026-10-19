import type { InboxMailbox } from "@avazal/schema/mail";

export type SyncTone = "quiet" | "progress" | "warning" | "error";

export interface SyncStatus {
  readonly label: string;
  readonly needsReconnect: boolean;
  readonly tone: SyncTone;
}

type MailboxSync = Pick<InboxMailbox, "status"> &
  Partial<Pick<InboxMailbox, "sorting">>;

type Rule = (mailbox: MailboxSync) => SyncStatus | null;

const whenStatus =
  (status: string, result: SyncStatus): Rule =>
  (mailbox) =>
    mailbox.status === status ? result : null;

const importing: Rule = ({ status, sorting }) => {
  if (sorting && sorting.total > 0) {
    return {
      label: `Importing · ${sorting.sorted} of ${sorting.total} sorted`,
      needsReconnect: false,
      tone: "progress",
    };
  }
  return status === "Backfilling"
    ? {
        label: "Importing the last 30 days",
        needsReconnect: false,
        tone: "progress",
      }
    : null;
};

const BY_SEVERITY: readonly Rule[] = [
  whenStatus("ReauthRequired", {
    label: "Gmail needs reconnecting",
    needsReconnect: true,
    tone: "error",
  }),
  whenStatus("Degraded", {
    label: "Sync delayed",
    needsReconnect: false,
    tone: "warning",
  }),
  importing,
  whenStatus("Connecting", {
    label: "Connecting Gmail",
    needsReconnect: false,
    tone: "quiet",
  }),
];

export const syncStatus = (
  mailboxes: readonly MailboxSync[]
): SyncStatus | null => {
  for (const rule of BY_SEVERITY) {
    const status = mailboxes.map(rule).find((result) => result !== null);
    if (status) {
      return status;
    }
  }
  return null;
};
