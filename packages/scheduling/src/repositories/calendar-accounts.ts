import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  mailAccount,
} from "@avazal/db/schema";
import { connectedViewerAccountIds } from "@avazal/mail/repositories/viewer";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { hasCapability } from "@avazal/schema/providers/capability";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Option } from "effect";

type Db = typeof Database.Service;

const readGmailAccounts = (db: Db, viewer: Session) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      scope: mailAccount.scope,
    })
    .from(mailAccount)
    .where(
      and(
        inArray(mailAccount.id, connectedViewerAccountIds(db, viewer)),
        eq(mailAccount.provider, "gmail")
      )
    );

type GmailAccount = Omit<
  Awaited<ReturnType<typeof readGmailAccounts>>[number],
  "id"
> & { readonly id: MailAccountId };

interface CalendarAccounts {
  readonly accounts: readonly GmailAccount[];
  readonly calendar: Option.Option<GmailAccount>;
}

export type CalendarAccountOf = (
  viewer: Session
) => Effect.Effect<CalendarAccounts>;

export const calendarAccountOf: Effect.Effect<
  CalendarAccountOf,
  never,
  Database
> = Effect.map(
  Database,
  (db) => (viewer) =>
    Effect.promise(() => readGmailAccounts(db, viewer)).pipe(
      Effect.map((rows) =>
        rows.map((row) => ({ ...row, id: toMailAccountId(row.id) }))
      ),
      Effect.map((accounts) => ({
        accounts,
        calendar: Option.fromNullable(
          accounts.find(({ scope }) => hasCapability(scope, "calendar"))
        ),
      }))
    )
);

export const readPrimaryCalendarId = (db: Db, accountId: string) =>
  db
    .select({ googleId: calendarCalendar.googleId })
    .from(calendarCalendar)
    .where(
      and(
        eq(calendarCalendar.accountId, accountId),
        eq(calendarCalendar.primary, true)
      )
    )
    .limit(1);

export const hasSyncedEvent = (db: Db, accountId: string, googleId: string) =>
  db
    .select({ id: calendarEvent.id })
    .from(calendarEvent)
    .where(
      and(
        eq(calendarEvent.accountId, accountId),
        eq(calendarEvent.googleId, googleId)
      )
    )
    .limit(1);
