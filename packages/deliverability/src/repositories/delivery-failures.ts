import { mailScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailDeliveryFailure } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DeliveryFailure } from "../domain/dns/records";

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

export const Failures = sealedTable(mailDeliveryFailure, {
  scope: ["accountId", mailScope],
  rowId: ["reportMessageId", "recipientLookup"],
  cells: {
    recipient: Schema.String,
    diagnostic: Schema.NullOr(Schema.String),
  },
  lookups: {
    recipientLookup: { from: "recipient", value: (cells) => cells.recipient },
  },
});

const decode = Schema.decodeUnknownSync(DeliveryFailure);

const byReportThenRecipient = (left: DeliveryFailure, right: DeliveryFailure) =>
  left.reportedAt.getTime() - right.reportedAt.getTime() ||
  left.recipient.localeCompare(right.recipient);

export const DeliveryFailuresLive: Layer.Layer<
  DeliveryFailures,
  never,
  Database | SealedTables
> = Layer.effect(
  DeliveryFailures,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DeliveryFailures.${name}`));
    const opened = (
      rows: readonly (typeof mailDeliveryFailure.$inferSelect)[]
    ) =>
      Effect.map(sealed.open(Failures, rows), (found) =>
        found.map((row) => decode(row))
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
          : sealed.seal(Failures, failures).pipe(
              Effect.flatMap((rows) =>
                query("record", () =>
                  db
                    .insert(mailDeliveryFailure)
                    .values(rows)
                    .onConflictDoNothing()
                    .returning()
                )
              ),
              Effect.flatMap(opened)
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
