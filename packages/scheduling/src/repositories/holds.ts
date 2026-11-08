import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  calendarHold,
} from "@avazal/db/schema";
import { LiveHoldState } from "@avazal/schema/calendar/holds";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { and, asc, eq, inArray, lte, notExists, type SQL } from "drizzle-orm";
import { Effect } from "effect";
import { ENDED_STATES } from "../domain/hold";
import { CalendarHolds } from "./sealed-holds";

type Db = typeof Database.Service;

export interface HoldRow
  extends Omit<typeof calendarHold.$inferSelect, "accountId" | "label"> {
  readonly accountId: MailAccountId;
  readonly label: string;
}

const decodedHold = <Row extends { readonly accountId: string }>(row: Row) => ({
  ...row,
  accountId: toMailAccountId(row.accountId),
});

type NewHold = Omit<typeof calendarHold.$inferInsert, "label"> & {
  readonly label: string;
};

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
      Effect.flatMap((rows) => sealed.open(CalendarHolds, rows)),
      Effect.map((rows) => rows.map(decodedHold))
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
        Effect.map(([row]) =>
          row === undefined ? undefined : decodedHold(row)
        )
      ),
  };
});
