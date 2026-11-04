import { orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  calendarHold,
  mailAccount,
  mailDraft,
  mailThread,
} from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/sealed-drafts";
import { MailThreads } from "@avazal/mail/sealed-tables";
import { LiveHoldState } from "@avazal/schema/holds";
import type { ProposedSlots, StoredAcceptance } from "@avazal/schema/meeting";
import { and, asc, eq, inArray, lte, notExists, type SQL } from "drizzle-orm";
import { type Cause, Effect, Schema } from "effect";
import { ENDED_STATES } from "../domain/hold";

type Db = typeof Database.Service;

export const CalendarHolds = sealedTable(calendarHold, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { label: Schema.String },
});

export interface HoldRow
  extends Omit<typeof calendarHold.$inferSelect, "label"> {
  readonly label: string;
}

type NewHold = Omit<typeof calendarHold.$inferInsert, "label"> & {
  readonly label: string;
};

const readOwnedDraft = async (db: Db, userId: string, draftId: string) => {
  const [draft] = await db
    .select({
      id: mailDraft.id,
      organizationId: mailDraft.organizationId,
      proposedSlots: mailDraft.proposedSlots,
      acceptance: mailDraft.acceptance,
      accountId: mailThread.accountId,
      providerThreadId: mailThread.providerThreadId,
      subject: mailThread.subject,
    })
    .from(mailDraft)
    .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
    .innerJoin(mailThread, eq(mailThread.id, mailDraft.threadId))
    .where(and(eq(mailDraft.id, draftId), eq(mailAccount.userId, userId)))
    .limit(1);
  return draft;
};

type StoredDraft = NonNullable<Awaited<ReturnType<typeof readOwnedDraft>>>;

export interface OwnedDraft
  extends Omit<StoredDraft, "acceptance" | "proposedSlots" | "subject"> {
  readonly acceptance: StoredAcceptance | null;
  readonly proposedSlots: ProposedSlots | null;
  readonly subject: string;
}

export type OwnedDrafts = (
  userId: string,
  draftId: string
) => Effect.Effect<OwnedDraft, Cause.NoSuchElementException>;

export const ownedDrafts: Effect.Effect<
  OwnedDrafts,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (userId, draftId) =>
    Effect.promise(() => readOwnedDraft(db, userId, draftId)).pipe(
      Effect.flatMap((draft) =>
        draft === undefined
          ? Effect.succeed([])
          : sealed.open(MailThreads, [draft])
      ),
      Effect.flatMap((rows) => sealed.open(MailDrafts, rows)),
      Effect.flatMap((opened) => Effect.fromNullable(opened[0]))
    );
});

export const readPrimaryCalendarId = async (db: Db, accountId: string) => {
  const [primary] = await db
    .select({ googleId: calendarCalendar.googleId })
    .from(calendarCalendar)
    .where(
      and(
        eq(calendarCalendar.accountId, accountId),
        eq(calendarCalendar.primary, true)
      )
    )
    .limit(1);
  return primary?.googleId;
};

const readHolds = (db: Db, where: SQL | undefined) =>
  db
    .select()
    .from(calendarHold)
    .where(where)
    .orderBy(asc(calendarHold.slotStart));

const draftHoldsWhere = (draftId: string, userId?: string) =>
  and(
    eq(calendarHold.draftId, draftId),
    userId === undefined ? undefined : eq(calendarHold.userId, userId)
  );

const accountHoldsWhere = (accountId: string) =>
  eq(calendarHold.accountId, accountId);

const dueHoldsWhere = (at: Date) =>
  and(
    inArray(calendarHold.state, LiveHoldState.literals),
    lte(calendarHold.expiresAt, at)
  );

const unseenHoldsWhere = (db: Db, accountId: string) =>
  and(
    eq(calendarHold.accountId, accountId),
    eq(calendarHold.state, "Held"),
    notExists(
      db
        .select({ id: calendarEvent.id })
        .from(calendarEvent)
        .where(
          and(
            eq(calendarEvent.accountId, calendarHold.accountId),
            eq(calendarEvent.googleId, calendarHold.googleEventId)
          )
        )
    )
  );

/* One row per draft slot: an ended hold makes way, a live or confirmed one wins. */
const requestHold = (db: Db, hold: typeof calendarHold.$inferInsert) =>
  db.transaction(async (tx) => {
    const sameSlot = and(
      eq(calendarHold.draftId, hold.draftId),
      eq(calendarHold.slotStart, hold.slotStart)
    );
    await tx
      .delete(calendarHold)
      .where(and(sameSlot, inArray(calendarHold.state, ENDED_STATES)));
    await tx.insert(calendarHold).values(hold).onConflictDoNothing();
    const [row] = await tx.select().from(calendarHold).where(sameSlot);
    return row;
  });

export type HoldWrite = Pick<HoldRow, "state" | "updatedAt"> &
  Partial<Pick<HoldRow, "etag">>;

export const writeHoldState = (db: Db, row: HoldRow, changes: HoldWrite) =>
  db
    .update(calendarHold)
    .set(changes)
    .where(and(eq(calendarHold.id, row.id), eq(calendarHold.state, row.state)))
    .returning({ id: calendarHold.id })
    .then((rows) => rows.length > 0);

export interface HoldRowsShape {
  readonly account: (accountId: string) => Effect.Effect<readonly HoldRow[]>;
  readonly draft: (
    draftId: string,
    userId?: string
  ) => Effect.Effect<readonly HoldRow[]>;
  readonly due: (at: Date) => Effect.Effect<readonly HoldRow[]>;
  readonly request: (hold: NewHold) => Effect.Effect<HoldRow | undefined>;
  readonly unseen: (accountId: string) => Effect.Effect<readonly HoldRow[]>;
}

export const holdRows: Effect.Effect<
  HoldRowsShape,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const opened = (where: SQL | undefined) =>
    Effect.promise(() => readHolds(db, where)).pipe(
      Effect.flatMap((rows) => sealed.open(CalendarHolds, rows))
    );
  return {
    account: (accountId) => opened(accountHoldsWhere(accountId)),
    draft: (draftId, userId) => opened(draftHoldsWhere(draftId, userId)),
    due: (at) => opened(dueHoldsWhere(at)),
    unseen: (accountId) => opened(unseenHoldsWhere(db, accountId)),
    request: (hold) =>
      sealed.seal(CalendarHolds, [hold]).pipe(
        Effect.flatMap(([row]) =>
          row === undefined
            ? Effect.succeed([])
            : Effect.promise(() => requestHold(db, row)).pipe(
                Effect.map((stored) => (stored === undefined ? [] : [stored]))
              )
        ),
        Effect.flatMap((rows) => sealed.open(CalendarHolds, rows)),
        Effect.map(([row]) => row)
      ),
  };
});
