import { Database } from "@avazal/db/client";
import { mailRecipientSuppression } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { RecipientSuppression } from "../domain/records";

export interface RecipientSuppressionsShape {
  readonly active: (
    accountId: MailAccountId,
    addresses: readonly string[],
    now: Date
  ) => Effect.Effect<readonly RecipientSuppression[]>;
  readonly activeFor: (
    accountIds: readonly MailAccountId[],
    now: Date
  ) => Effect.Effect<readonly RecipientSuppression[]>;
  readonly get: (
    accountId: MailAccountId,
    address: string
  ) => Effect.Effect<Option.Option<RecipientSuppression>>;
  readonly suppress: (
    suppressions: readonly RecipientSuppression[]
  ) => Effect.Effect<void>;
}

export class RecipientSuppressions extends Context.Tag(
  "@avazal/deliverability/RecipientSuppressions"
)<RecipientSuppressions, RecipientSuppressionsShape>() {}

const decode = Schema.decodeUnknownSync(RecipientSuppression);

export const RecipientSuppressionsLive = Layer.effect(
  RecipientSuppressions,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(
        Effect.withSpan(`RecipientSuppressions.${name}`)
      );

    const unexpired = (now: Date) =>
      or(
        isNull(mailRecipientSuppression.expiresAt),
        gt(mailRecipientSuppression.expiresAt, now)
      );

    return RecipientSuppressions.of({
      active: (accountId, addresses, now) =>
        addresses.length === 0
          ? Effect.succeed([])
          : query("active", () =>
              db
                .select()
                .from(mailRecipientSuppression)
                .where(
                  and(
                    eq(mailRecipientSuppression.accountId, accountId),
                    inArray(mailRecipientSuppression.address, [...addresses]),
                    unexpired(now)
                  )
                )
            ).pipe(
              Effect.map((rows) => rows.map((row) => decode(row))),
              Effect.annotateLogs({ accountId })
            ),
      activeFor: (accountIds, now) =>
        accountIds.length === 0
          ? Effect.succeed([])
          : query("activeFor", () =>
              db
                .select()
                .from(mailRecipientSuppression)
                .where(
                  and(
                    inArray(mailRecipientSuppression.accountId, [
                      ...accountIds,
                    ]),
                    unexpired(now)
                  )
                )
                .orderBy(
                  desc(mailRecipientSuppression.createdAt),
                  mailRecipientSuppression.address
                )
            ).pipe(Effect.map((rows) => rows.map((row) => decode(row)))),
      get: (accountId, address) =>
        query("get", () =>
          db
            .select()
            .from(mailRecipientSuppression)
            .where(
              and(
                eq(mailRecipientSuppression.accountId, accountId),
                eq(mailRecipientSuppression.address, address)
              )
            )
        ).pipe(
          Effect.map((rows) => Option.map(Option.fromNullable(rows[0]), decode))
        ),
      suppress: (suppressions) =>
        suppressions.length === 0
          ? Effect.void
          : query("suppress", () =>
              db
                .insert(mailRecipientSuppression)
                .values([...suppressions])
                .onConflictDoNothing()
            ).pipe(Effect.asVoid),
    });
  })
);
