import { mailScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailRecipientSuppression } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { and, eq, gt, inArray, isNull, or, type SQL } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { RecipientSuppression, SuppressionReason } from "../domain/dns/records";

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

export const Suppressions = sealedTable(mailRecipientSuppression, {
  scope: ["accountId", mailScope],
  rowId: ["accountId", "addressLookup"],
  cells: { address: Schema.String, reason: SuppressionReason },
  lookups: {
    addressLookup: { from: "address", value: (cells) => cells.address },
  },
});

const decode = Schema.decodeUnknownSync(RecipientSuppression);

const newestFirst = (left: RecipientSuppression, right: RecipientSuppression) =>
  right.createdAt.getTime() - left.createdAt.getTime() ||
  left.address.localeCompare(right.address);

const unexpired = (now: Date) =>
  or(
    isNull(mailRecipientSuppression.expiresAt),
    gt(mailRecipientSuppression.expiresAt, now)
  );

export const RecipientSuppressionsLive: Layer.Layer<
  RecipientSuppressions,
  never,
  Database | SealedTables
> = Layer.effect(
  RecipientSuppressions,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const select = (name: string, where: SQL | undefined) =>
      Effect.promise(() =>
        db.select().from(mailRecipientSuppression).where(where)
      ).pipe(
        Effect.flatMap((rows) => sealed.open(Suppressions, rows)),
        Effect.map((rows) => rows.map((row) => decode(row))),
        Effect.withSpan(`RecipientSuppressions.${name}`)
      );

    const forAccount = (
      name: string,
      accountId: MailAccountId,
      addresses: readonly string[],
      now?: Date
    ) =>
      Effect.forEach(addresses, (address) =>
        sealed.lookup(Suppressions, "addressLookup", accountId, address)
      ).pipe(
        Effect.flatMap((lookups) =>
          select(
            name,
            and(
              eq(mailRecipientSuppression.accountId, accountId),
              or(...lookups),
              now === undefined ? undefined : unexpired(now)
            )
          )
        ),
        Effect.annotateLogs({ accountId })
      );

    return RecipientSuppressions.of({
      active: (accountId, addresses, now) =>
        addresses.length === 0
          ? Effect.succeed([])
          : forAccount("active", accountId, addresses, now),
      activeFor: (accountIds, now) =>
        accountIds.length === 0
          ? Effect.succeed([])
          : select(
              "activeFor",
              and(
                inArray(mailRecipientSuppression.accountId, [...accountIds]),
                unexpired(now)
              )
            ).pipe(Effect.map((found) => found.sort(newestFirst))),
      get: (accountId, address) =>
        forAccount("get", accountId, [address]).pipe(
          Effect.map((found) => Option.fromNullable(found[0]))
        ),
      suppress: (suppressions) =>
        suppressions.length === 0
          ? Effect.void
          : sealed.seal(Suppressions, suppressions).pipe(
              Effect.flatMap((rows) =>
                Effect.promise(() =>
                  db
                    .insert(mailRecipientSuppression)
                    .values(rows)
                    .onConflictDoNothing()
                )
              ),
              Effect.withSpan("RecipientSuppressions.suppress"),
              Effect.asVoid
            ),
    });
  })
);
