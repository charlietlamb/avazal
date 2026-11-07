import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { MailAccountStatusTag } from "@avazal/schema/mail/events";
import { Schema } from "effect";

export type SyncTone = "quiet" | "progress" | "warning" | "error";

export interface SyncStatus {
  readonly detail?: string;
  readonly href?: "/settings/sending-health";
  readonly label: string;
  readonly needsReconnect: boolean;
  readonly progress?: number;
  readonly tone: SyncTone;
}

type MailboxSync = Pick<InboxMailbox, "status"> &
  Partial<Pick<InboxMailbox, "sorting">>;

type Rule = (mailbox: MailboxSync) => SyncStatus | null;

const whenStatus =
  (status: MailAccountStatusTag, result: SyncStatus): Rule =>
  (mailbox) =>
    mailbox.status === status ? result : null;

const COUNT = new Intl.NumberFormat("en-US");

const backfilling = whenStatus("Backfilling", {
  label: "Importing the last 30 days",
  needsReconnect: false,
  tone: "progress",
});

const importing: Rule = (mailbox) => {
  const { sorting } = mailbox;
  if (sorting && sorting.total > 0) {
    return {
      label: "Sorting",
      detail: `${COUNT.format(sorting.sorted)} / ${COUNT.format(sorting.total)}`,
      needsReconnect: false,
      progress: sorting.sorted / sorting.total,
      tone: "progress",
    };
  }
  return backfilling(mailbox);
};

export interface RejectionNotice {
  readonly acknowledgedAt: Date | null;
  readonly lastRejectedAt: Date | null;
  readonly now: Date;
}

type StatusRule = (
  mailboxes: readonly MailboxSync[],
  notice: RejectionNotice | undefined
) => SyncStatus | null;

const anyMailbox =
  (rule: Rule): StatusRule =>
  (mailboxes) =>
    mailboxes.map(rule).find((result) => result !== null) ?? null;

const RECENT_REJECTION_MS = 7 * 24 * 60 * 60 * 1000;

const recentRejection: StatusRule = (_, notice) => {
  const at = notice?.lastRejectedAt;
  if (!(notice && at)) {
    return null;
  }
  const recent = notice.now.getTime() - at.getTime() <= RECENT_REJECTION_MS;
  const unseen = notice.acknowledgedAt === null || notice.acknowledgedAt < at;
  return recent && unseen
    ? {
        label: "Some mail was rejected",
        needsReconnect: false,
        tone: "warning",
        href: "/settings/sending-health",
      }
    : null;
};

const BY_SEVERITY: readonly StatusRule[] = [
  anyMailbox(
    whenStatus("ReauthRequired", {
      label: "Gmail needs reconnecting",
      needsReconnect: true,
      tone: "error",
    })
  ),
  anyMailbox(
    whenStatus("Degraded", {
      label: "Sync delayed",
      needsReconnect: false,
      tone: "warning",
    })
  ),
  recentRejection,
  anyMailbox(importing),
  anyMailbox(
    whenStatus("Connecting", {
      label: "Connecting Gmail",
      needsReconnect: false,
      tone: "quiet",
    })
  ),
];

export const syncStatus = (
  mailboxes: readonly MailboxSync[],
  notice?: RejectionNotice
): SyncStatus | null => {
  for (const rule of BY_SEVERITY) {
    const status = rule(mailboxes, notice);
    if (status) {
      return status;
    }
  }
  return null;
};

export type FirstSync = "importing" | "sorting";

const stillImporting = Schema.is(
  MailAccountStatusTag.pipe(Schema.pickLiteral("Connecting", "Backfilling"))
);

export const isImporting = ({ status }: Pick<InboxMailbox, "status">) =>
  stillImporting(status);

export const firstSync = (
  mailboxes: readonly MailboxSync[]
): FirstSync | null => {
  if (mailboxes.some(isImporting)) {
    return "importing";
  }
  return mailboxes.some(
    ({ sorting }) => sorting && sorting.sorted < sorting.total
  )
    ? "sorting"
    : null;
};
