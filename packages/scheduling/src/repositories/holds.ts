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
import { MailThreads } from "@avazal/mail/sealed-tables";
import { LiveHoldState } from "@avazal/schema/holds";
import { and, asc, eq, inArray, lte, notExists, type SQL } from "drizzle-orm";
import { type Cause, Effect } from "effect";
import { ENDED_STATES } from "../domain/hold";

type Db = typeof Database.Service;

export type HoldRow = typeof calendarHold.$inferSelect;

const readOwnedDraft = async (db: Db, userId: string, draftId: string) => {
  const [draft] = await db
    .select({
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

export interface OwnedDraft extends Omit<StoredDraft, "subject"> {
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

export const readDraftHolds = (db: Db, draftId: string, userId?: string) =>
  readHolds(
    db,
    and(
      eq(calendarHold.draftId, draftId),
      userId === undefined ? undefined : eq(calendarHold.userId, userId)
    )
  );

export const readDueHolds = (db: Db, at: Date) =>
  readHolds(
    db,
    and(
      inArray(calendarHold.state, LiveHoldState.literals),
      lte(calendarHold.expiresAt, at)
    )
  );

export const readUnseenHolds = (db: Db, accountId: string) =>
  readHolds(
    db,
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
    )
  );

// One row per draft slot: an ended hold makes way, a live or confirmed one wins.
export const requestHold = (db: Db, hold: typeof calendarHold.$inferInsert) =>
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

export const writeHoldState = (
  db: Db,
  row: HoldRow,
  changes: Pick<HoldRow, "state" | "updatedAt"> & Partial<Pick<HoldRow, "etag">>
) =>
  db
    .update(calendarHold)
    .set(changes)
    .where(and(eq(calendarHold.id, row.id), eq(calendarHold.state, row.state)));
