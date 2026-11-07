import { GMAIL_PROVIDER_ID } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { and, eq, notInArray } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { INACTIVE_STATUSES } from "../../domain/account";
import { MailJobs } from "../mail-jobs";

export const GmailNotification = Schema.Struct({
  emailAddress: Schema.String,
  historyId: Schema.Union(Schema.String, Schema.Number),
});
export type GmailNotification = typeof GmailNotification.Type;

export interface NotifyMailboxShape {
  readonly notify: (
    notification: GmailNotification
  ) => Effect.Effect<number, Transient>;
}

export class NotifyMailbox extends Context.Tag("@avazal/mail/NotifyMailbox")<
  NotifyMailbox,
  NotifyMailboxShape
>() {}

export const NotifyMailboxLive = Layer.effect(
  NotifyMailbox,
  Effect.gen(function* () {
    const db = yield* Database;
    const jobs = yield* MailJobs;
    return NotifyMailbox.of({
      notify: (notification) =>
        Effect.gen(function* () {
          const accounts = yield* Effect.tryPromise({
            try: () =>
              db
                .select({ id: mailAccount.id })
                .from(mailAccount)
                .where(
                  and(
                    eq(mailAccount.provider, GMAIL_PROVIDER_ID),
                    eq(mailAccount.email, notification.emailAddress),
                    notInArray(mailAccount.status, [...INACTIVE_STATUSES])
                  )
                ),
            catch: () => new Transient({ reason: "account lookup failed" }),
          });
          yield* Effect.forEach(accounts, ({ id }) =>
            jobs.enqueue({
              _tag: "Sync",
              accountId: toMailAccountId(id),
              historyId: String(notification.historyId),
            })
          );
          return accounts.length;
        }).pipe(Effect.withSpan("NotifyMailbox.notify")),
    });
  })
);
