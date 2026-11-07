import { Database } from "@avazal/db/client";
import { mailSendingDomain } from "@avazal/db/schema";
import {
  appendEvents,
  lockAccount,
} from "@avazal/mail/repositories/sync/events";
import type { MailAccountId, MailEvent } from "@avazal/schema/mail/events";
import type { HealthState } from "@avazal/schema/mail/sending/deliverability";
import { and, eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DomainChecks, SendingDomain } from "../domain/dns/records";
import { summarise } from "../domain/health/health";
import { PostmasterRecord } from "../domain/postmaster";

export interface SendingDomainsShape {
  readonly get: (
    organizationId: string,
    domain: string
  ) => Effect.Effect<Option.Option<SendingDomain>>;
  readonly save: (
    domain: Omit<SendingDomain, "firstCheckedAt" | "postmaster" | "warmUp">,
    accounts: readonly MailAccountId[]
  ) => Effect.Effect<SavedDomain>;
  readonly savePostmaster: (
    organizationId: string,
    domain: string,
    record: PostmasterRecord
  ) => Effect.Effect<Option.Option<SendingDomain>>;
  readonly setWarmUp: (
    organizationId: string,
    domain: string,
    warmUp: boolean
  ) => Effect.Effect<Option.Option<SendingDomain>>;
  readonly verifiedPostmaster: () => Effect.Effect<readonly SendingDomain[]>;
}

export interface SavedDomain {
  readonly changed: Option.Option<HealthState>;
  readonly domain: SendingDomain;
}

export class SendingDomains extends Context.Tag(
  "@avazal/deliverability/SendingDomains"
)<SendingDomains, SendingDomainsShape>() {}

const decode = Schema.decodeUnknownSync(SendingDomain);

const decodeChecks = Schema.decodeUnknownSync(DomainChecks);

const changedState = (
  previous: unknown,
  checks: DomainChecks
): Option.Option<HealthState> => {
  if (previous === undefined) {
    return Option.none();
  }
  const state = summarise(checks).state;
  return summarise(decodeChecks(previous)).state === state
    ? Option.none()
    : Option.some(state);
};

const changedEvents = (
  domain: string,
  accounts: readonly MailAccountId[],
  changed: Option.Option<HealthState>
): readonly MailEvent[] =>
  Option.match(changed, {
    onNone: () => [],
    onSome: (state) =>
      accounts.toSorted().map((accountId) => ({
        _tag: "sending_health.changed" as const,
        accountId,
        domain,
        state,
      })),
  });
const encodeChecks = Schema.encodeSync(DomainChecks);
const encodePostmaster = Schema.encodeSync(PostmasterRecord);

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
      savePostmaster: (organizationId, domain, record) =>
        query("savePostmaster", () =>
          db
            .update(mailSendingDomain)
            .set({ postmaster: encodePostmaster(record) })
            .where(
              and(
                eq(mailSendingDomain.organizationId, organizationId),
                eq(mailSendingDomain.domain, domain)
              )
            )
            .returning()
        ).pipe(
          Effect.map((rows) =>
            Option.map(Option.fromNullable(rows[0]), decode)
          ),
          Effect.annotateLogs({ organizationId, domain })
        ),
      setWarmUp: (organizationId, domain, warmUp) =>
        query("setWarmUp", () =>
          db
            .update(mailSendingDomain)
            .set({ warmUp })
            .where(
              and(
                eq(mailSendingDomain.organizationId, organizationId),
                eq(mailSendingDomain.domain, domain)
              )
            )
            .returning()
        ).pipe(
          Effect.map((rows) =>
            Option.map(Option.fromNullable(rows[0]), decode)
          ),
          Effect.annotateLogs({ organizationId, domain, warmUp })
        ),
      verifiedPostmaster: () =>
        query("verifiedPostmaster", () =>
          db
            .select()
            .from(mailSendingDomain)
            .where(sql`${mailSendingDomain.postmaster}->>'status' = 'verified'`)
        ).pipe(Effect.map((rows) => rows.map((row) => decode(row)))),
      save: (sending, accounts) =>
        query("save", () => {
          const checks = encodeChecks(sending.checks);
          return db.transaction(async (tx) => {
            const [previous] = await tx
              .select({ checks: mailSendingDomain.checks })
              .from(mailSendingDomain)
              .where(
                and(
                  eq(mailSendingDomain.organizationId, sending.organizationId),
                  eq(mailSendingDomain.domain, sending.domain)
                )
              )
              .for("update");
            const changed = changedState(previous?.checks, sending.checks);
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
            for (const event of changedEvents(
              sending.domain,
              accounts,
              changed
            )) {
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
            return { changed, row };
          });
        }).pipe(
          Effect.map(({ changed, row }) => ({ changed, domain: decode(row) })),
          Effect.annotateLogs({
            organizationId: sending.organizationId,
            domain: sending.domain,
          })
        ),
    });
  })
);
