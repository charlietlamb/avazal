import type { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { mailDeliveryFailure } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DeliveryFailure } from "../domain/records";
import { addressLookup, failureCells, failureRowId } from "./sealed-rows";

export interface DeliveryFailuresShape {
  readonly forSentMessages: (
    sentMessageIds: readonly string[]
  ) => Effect.Effect<readonly DeliveryFailure[]>;
  readonly get: (
    reportMessageId: string,
    recipient: string
  ) => Effect.Effect<Option.Option<DeliveryFailure>>;
  readonly record: (
    failures: readonly DeliveryFailure[]
  ) => Effect.Effect<readonly DeliveryFailure[]>;
  readonly since: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly DeliveryFailure[]>;
}

export class DeliveryFailures extends Context.Tag(
  "@avazal/deliverability/DeliveryFailures"
)<DeliveryFailures, DeliveryFailuresShape>() {}

type FailureRow = typeof mailDeliveryFailure.$inferSelect;

const decode = Schema.decodeUnknownSync(DeliveryFailure);

const failureOf = (keys: ScopeKeys, row: FailureRow): DeliveryFailure =>
  decode({
    ...row,
    ...failureCells.open(keys, failureRowId(row), {
      recipient: row.recipient,
      diagnostic: row.diagnostic,
    }),
  });

const sealedFailure = (keys: ScopeKeys, failure: DeliveryFailure) => {
  const recipientLookup = addressLookup(keys, failure.recipient);
  return {
    ...failure,
    recipientLookup,
    ...failureCells.seal(
      keys,
      failureRowId({
        reportMessageId: failure.reportMessageId,
        recipientLookup,
      }),
      { recipient: failure.recipient, diagnostic: failure.diagnostic }
    ),
  };
};

const byReportThenRecipient = (left: DeliveryFailure, right: DeliveryFailure) =>
  left.reportedAt.getTime() - right.reportedAt.getTime() ||
  left.recipient.localeCompare(right.recipient);

export const DeliveryFailuresLive: Layer.Layer<
  DeliveryFailures,
  never,
  Database | Keyring
> = Layer.effect(
  DeliveryFailures,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DeliveryFailures.${name}`));
    const opened = (rows: readonly FailureRow[]) =>
      Effect.map(keyring.many(rows.map((row) => row.accountId)), (keys) =>
        rows.map((row) => failureOf(keys.of(row.accountId), row))
      );

    return DeliveryFailures.of({
      forSentMessages: (sentMessageIds) =>
        sentMessageIds.length === 0
          ? Effect.succeed([])
          : query("forSentMessages", () =>
              db
                .select()
                .from(mailDeliveryFailure)
                .where(
                  inArray(mailDeliveryFailure.sentMessageId, [
                    ...sentMessageIds,
                  ])
                )
            ).pipe(
              Effect.flatMap(opened),
              Effect.map((failures) => failures.sort(byReportThenRecipient))
            ),
      get: (reportMessageId, recipient) =>
        query("get", () =>
          db
            .select()
            .from(mailDeliveryFailure)
            .where(eq(mailDeliveryFailure.reportMessageId, reportMessageId))
        ).pipe(
          Effect.flatMap(opened),
          Effect.map((failures) =>
            Option.fromNullable(
              failures.find(
                (failure) =>
                  failure.recipient.toLowerCase() === recipient.toLowerCase()
              )
            )
          )
        ),
      record: (failures) =>
        failures.length === 0
          ? Effect.succeed([])
          : Effect.flatMap(
              keyring.many(failures.map((failure) => failure.accountId)),
              (keys) =>
                query("record", () =>
                  db
                    .insert(mailDeliveryFailure)
                    .values(
                      failures.map((failure) =>
                        sealedFailure(keys.of(failure.accountId), failure)
                      )
                    )
                    .onConflictDoNothing()
                    .returning()
                ).pipe(
                  Effect.map((rows) =>
                    rows.map((row) => failureOf(keys.of(row.accountId), row))
                  )
                )
            ),
      since: (accountId, since) =>
        query("since", () =>
          db
            .select()
            .from(mailDeliveryFailure)
            .where(
              and(
                eq(mailDeliveryFailure.accountId, accountId),
                gte(mailDeliveryFailure.reportedAt, since)
              )
            )
            .orderBy(asc(mailDeliveryFailure.reportedAt))
        ).pipe(Effect.flatMap(opened), Effect.annotateLogs({ accountId })),
    });
  })
);
