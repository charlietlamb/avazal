import { Database } from "@avazal/db/client";
import { mailSendingDomain } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount } from "@avazal/mail/event-log";
import type { MailEvent } from "@avazal/mail/events";
import type { HealthState } from "@avazal/schema/deliverability";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DomainChecks, SendingDomain } from "../domain/records";

export interface SendingDomainsShape {
  readonly get: (
    organizationId: string,
    domain: string
  ) => Effect.Effect<Option.Option<SendingDomain>>;
  readonly save: (
    domain: Omit<SendingDomain, "firstCheckedAt">,
    change?: HealthChange
  ) => Effect.Effect<SendingDomain>;
}

export interface HealthChange {
  readonly accounts: readonly MailAccountId[];
  readonly state: HealthState;
}

export class SendingDomains extends Context.Tag(
  "@avazal/deliverability/SendingDomains"
)<SendingDomains, SendingDomainsShape>() {}

const decode = Schema.decodeUnknownSync(SendingDomain);

const changedEvents = (
  domain: string,
  change: HealthChange | undefined
): readonly MailEvent[] =>
  change === undefined
    ? []
    : change.accounts.toSorted().map((accountId) => ({
        _tag: "sending_health.changed",
        accountId,
        domain,
        state: change.state,
      }));
const encodeChecks = Schema.encodeSync(DomainChecks);

export const SendingDomainsLive = Layer.effect(
  SendingDomains,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`SendingDomains.${name}`));

    return SendingDomains.of({
      get: (organizationId, domain) =>
        query("get", () =>
          db
            .select()
            .from(mailSendingDomain)
            .where(
              and(
                eq(mailSendingDomain.organizationId, organizationId),
                eq(mailSendingDomain.domain, domain)
              )
            )
        ).pipe(
          Effect.map((rows) =>
            Option.map(Option.fromNullable(rows[0]), decode)
          ),
          Effect.annotateLogs({ organizationId, domain })
        ),
      save: (sending, change) =>
        query("save", () => {
          const checks = encodeChecks(sending.checks);
          return db.transaction(async (tx) => {
            const [row] = await tx
              .insert(mailSendingDomain)
              .values({
                organizationId: sending.organizationId,
                domain: sending.domain,
                checks,
                checkedAt: sending.checkedAt,
                firstCheckedAt: sending.checkedAt,
              })
              .onConflictDoUpdate({
                target: [
                  mailSendingDomain.organizationId,
                  mailSendingDomain.domain,
                ],
                set: { checks, checkedAt: sending.checkedAt },
              })
              .returning();
            for (const event of changedEvents(sending.domain, change)) {
              await lockAccount(tx, event.accountId);
              await appendEvents(
                tx,
                {
                  accountId: event.accountId,
                  organizationId: sending.organizationId,
                },
                [event],
                sending.checkedAt
              );
            }
            return [row];
          });
        }).pipe(
          Effect.map(([row]) => decode(row)),
          Effect.annotateLogs({
            organizationId: sending.organizationId,
            domain: sending.domain,
          })
        ),
    });
  })
);
