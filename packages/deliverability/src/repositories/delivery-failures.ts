import { Database } from "@avazal/db/client";
import { mailDeliveryFailure } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DeliveryFailure } from "../domain/records";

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

const decode = Schema.decodeUnknownSync(DeliveryFailure);
const decodeAll = (rows: readonly unknown[]) => rows.map((row) => decode(row));

export const DeliveryFailuresLive = Layer.effect(
  DeliveryFailures,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DeliveryFailures.${name}`));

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
                .orderBy(
                  asc(mailDeliveryFailure.reportedAt),
                  asc(mailDeliveryFailure.recipient)
                )
            ).pipe(Effect.map(decodeAll)),
      get: (reportMessageId, recipient) =>
        query("get", () =>
          db
            .select()
            .from(mailDeliveryFailure)
            .where(
              and(
                eq(mailDeliveryFailure.reportMessageId, reportMessageId),
                eq(mailDeliveryFailure.recipient, recipient)
              )
            )
        ).pipe(
          Effect.map((rows) => Option.map(Option.fromNullable(rows[0]), decode))
        ),
      record: (failures) =>
        failures.length === 0
          ? Effect.succeed([])
          : query("record", () =>
              db
                .insert(mailDeliveryFailure)
                .values([...failures])
                .onConflictDoNothing()
                .returning()
            ).pipe(Effect.map(decodeAll)),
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
        ).pipe(Effect.map(decodeAll), Effect.annotateLogs({ accountId })),
    });
  })
);
