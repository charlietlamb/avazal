import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailEvent } from "@avazal/db/schema";
import {
  type MailAccountId,
  MailAccountStatus,
  MailEvent,
} from "@avazal/schema/mail/events";
import { hasGmailSyncScope } from "@avazal/schema/providers/capability";
import { eq, sql } from "drizzle-orm";
import { type Effect, Schema } from "effect";
import {
  type AccountSignal,
  type SignalFor,
  transition,
} from "../../domain/account";
import {
  encodeUnstampedAccountHint,
  type UnstampedAccountHint,
} from "../../domain/hint-payload";

type Db = typeof Database.Service;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type RunEffect = <A>(effect: Effect.Effect<A>) => Promise<A>;

export interface Sealing {
  readonly run: RunEffect;
  readonly sealed: typeof SealedTables.Service;
}

export const MAIL_EVENTS_CHANNEL = "mail_events";

const encodeEvent = Schema.encodeSync(MailEvent);
const decodeStatus = Schema.decodeUnknownSync(MailAccountStatus);

export const statusOf = (row: {
  readonly status: string;
  readonly statusReason: string | null;
}) => decodeStatus({ _tag: row.status, reason: row.statusReason });

export const statusColumns = (status: MailAccountStatus) => ({
  status: status._tag,
  statusReason: status._tag === "Degraded" ? status.reason : null,
});

export const appendEvents = async (
  tx: Tx,
  account: {
    readonly accountId: MailAccountId;
    readonly organizationId: string;
  },
  events: readonly MailEvent[],
  now: Date
) => {
  if (events.length === 0) {
    return;
  }
  const [state] = await tx
    .update(mailAccount)
    .set({ eventSeq: sql`${mailAccount.eventSeq} + ${events.length}` })
    .where(eq(mailAccount.id, account.accountId))
    .returning({ last: mailAccount.eventSeq });
  const first = (state?.last ?? events.length) - events.length + 1;
  await tx.insert(mailEvent).values(
    events.map((event, index) => ({
      accountId: account.accountId,
      organizationId: account.organizationId,
      seq: first + index,
      type: event._tag,
      payload: encodeEvent(event),
      createdAt: now,
    }))
  );
  await notifyAccountChanged(tx, {
    accountId: account.accountId,
    organizationId: account.organizationId,
    seq: first + events.length - 1,
  });
};

export const notifyAccountChanged = (tx: Tx, hint: UnstampedAccountHint) =>
  tx.execute(
    sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, (${encodeUnstampedAccountHint(hint)}::jsonb || jsonb_build_object('userId', ${mailAccount.userId}))::text) FROM ${mailAccount} WHERE ${eq(mailAccount.id, hint.accountId)}`
  );

export const lockAccount = (tx: Tx, accountId: MailAccountId) =>
  tx
    .select({ id: mailAccount.id })
    .from(mailAccount)
    .where(eq(mailAccount.id, accountId))
    .for("update");

export const applySignalInTx = async (
  tx: Tx,
  accountId: MailAccountId,
  signal: AccountSignal,
  now: Date
) => {
  const [row] = await tx
    .select({
      organizationId: mailAccount.organizationId,
      scope: mailAccount.scope,
      status: mailAccount.status,
      statusReason: mailAccount.statusReason,
    })
    .from(mailAccount)
    .where(eq(mailAccount.id, accountId))
    .for("update");
  if (!row) {
    return;
  }
  const current = statusOf(row);
  const next = transition(current, signal as SignalFor<MailAccountStatus>);
  const reason = signal._tag === "AuthRevoked" ? signal.reason : undefined;
  if (!next || (reason && hasGmailSyncScope(row.scope))) {
    return;
  }
  const columns = statusColumns(next);
  const statusReason = reason ?? columns.statusReason;
  if (
    current._tag === "ReauthRequired" &&
    next._tag === current._tag &&
    row.statusReason === statusReason
  ) {
    return;
  }
  await tx
    .update(mailAccount)
    .set({ ...columns, statusReason, updatedAt: now })
    .where(eq(mailAccount.id, accountId));
  await appendEvents(
    tx,
    { accountId, organizationId: row.organizationId },
    [{ _tag: "mailbox.status_changed", accountId, status: next }],
    now
  );
  return next;
};
