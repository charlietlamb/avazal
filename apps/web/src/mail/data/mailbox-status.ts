import type { InboxMailbox, SortProgress } from "@avazal/schema/mail/api/inbox";
import { MailAccountStatusTag } from "@avazal/schema/mail/events";
import { Schema } from "effect";

export type SyncTone = "quiet" | "progress" | "warning" | "error";

export interface SyncStatus {
  readonly detail?: string;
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

type StatusRule = (mailboxes: readonly MailboxSync[]) => SyncStatus | null;

const anyMailbox =
  (rule: Rule): StatusRule =>
  (mailboxes) =>
    mailboxes.map(rule).find((result) => result !== null) ?? null;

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
  mailboxes: readonly MailboxSync[]
): SyncStatus | null => {
  for (const rule of BY_SEVERITY) {
    const status = rule(mailboxes);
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

const reauthRequired = Schema.is(
  MailAccountStatusTag.pipe(Schema.pickLiteral("ReauthRequired"))
);

export const isReauthRequired = ({ status }: Pick<InboxMailbox, "status">) =>
  reauthRequired(status);

export const isDegraded = ({ status }: Pick<InboxMailbox, "status">) =>
  status === "Degraded";

const sumSorting = (
  mailboxes: readonly MailboxSync[],
  field: keyof SortProgress
) => mailboxes.reduce((sum, { sorting }) => sum + (sorting?.[field] ?? 0), 0);

export const importProgress = (
  mailboxes: readonly MailboxSync[]
): SortProgress | null => {
  const total = sumSorting(mailboxes, "total");
  return total === 0
    ? null
    : { sorted: sumSorting(mailboxes, "sorted"), total };
};
