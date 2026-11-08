import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { hasCapability } from "@avazal/schema/mail/sending/deliverability";
import { and, eq, ne } from "drizzle-orm";
import { Effect, Option } from "effect";

type Db = typeof Database.Service;

const readGmailAccounts = (db: Db, userId: string) =>
  db
    .select({
      id: mailAccount.id,
      email: mailAccount.email,
      scope: mailAccount.scope,
    })
    .from(mailAccount)
    .where(
      and(
        eq(mailAccount.userId, userId),
        eq(mailAccount.provider, "gmail"),
        ne(mailAccount.status, "Disconnected")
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
  userId: string
) => Effect.Effect<CalendarAccounts>;

export const calendarAccountOf: Effect.Effect<
  CalendarAccountOf,
  never,
  Database
> = Effect.map(
  Database,
  (db) => (userId) =>
    Effect.promise(() => readGmailAccounts(db, userId)).pipe(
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
