import { lookupCandidates } from "@avazal/crypto/blind-index";
import type { Keyring } from "@avazal/crypto/keyring";
import { mailScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { mailRecipientSuppression } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { RecipientSuppression } from "../domain/records";
import {
  addressLookup,
  suppressionCells,
  suppressionRowId,
} from "./sealed-rows";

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

type SuppressionRow = typeof mailRecipientSuppression.$inferSelect;

const decode = Schema.decodeUnknownSync(RecipientSuppression);

const suppressionOf = (
  keys: ScopeKeys,
  row: SuppressionRow
): RecipientSuppression =>
  decode({
    ...row,
    ...suppressionCells.open(keys, suppressionRowId(row), {
      address: row.address,
      reason: row.reason,
    }),
  });

const sealedSuppression = (
  keys: ScopeKeys,
  suppression: RecipientSuppression
) => {
  const lookup = addressLookup(keys, suppression.address);
  return {
    ...suppression,
    addressLookup: lookup,
    ...suppressionCells.seal(
      keys,
      suppressionRowId({
        accountId: suppression.accountId,
        addressLookup: lookup,
      }),
      { address: suppression.address, reason: suppression.reason }
    ),
  };
};

const newestFirst = (left: RecipientSuppression, right: RecipientSuppression) =>
  right.createdAt.getTime() - left.createdAt.getTime() ||
  left.address.localeCompare(right.address);

export const RecipientSuppressionsLive: Layer.Layer<
  RecipientSuppressions,
  never,
  Database | Keyring
> = Layer.effect(
  RecipientSuppressions,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(
        Effect.withSpan(`RecipientSuppressions.${name}`)
      );

    const unexpired = (now: Date) =>
      or(
        isNull(mailRecipientSuppression.expiresAt),
        gt(mailRecipientSuppression.expiresAt, now)
      );

    const forAccount = (
      accountId: MailAccountId,
      lookups: (keys: ScopeKeys) => Uint8Array[],
      now: Date | undefined,
      name: string
    ) =>
      Effect.flatMap(keyring.one(accountId), (keys) =>
        query(name, () =>
          db
            .select()
            .from(mailRecipientSuppression)
            .where(
              and(
                eq(mailRecipientSuppression.accountId, accountId),
                inArray(mailRecipientSuppression.addressLookup, lookups(keys)),
                now === undefined ? undefined : unexpired(now)
              )
            )
        ).pipe(
          Effect.map((rows) => rows.map((row) => suppressionOf(keys, row)))
        )
      ).pipe(Effect.annotateLogs({ accountId }));

    return RecipientSuppressions.of({
      active: (accountId, addresses, now) =>
        addresses.length === 0
          ? Effect.succeed([])
          : forAccount(
              accountId,
              (keys) =>
                addresses.flatMap((address) => lookupCandidates(keys, address)),
              now,
              "active"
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
            ).pipe(
              Effect.flatMap((rows) =>
                Effect.map(
                  keyring.many(rows.map((row) => row.accountId)),
                  (keys) =>
                    rows
                      .map((row) => suppressionOf(keys.of(row.accountId), row))
                      .sort(newestFirst)
                )
              )
            ),
      get: (accountId, address) =>
        forAccount(
          accountId,
          (keys) => lookupCandidates(keys, address),
          undefined,
          "get"
        ).pipe(Effect.map((found) => Option.fromNullable(found[0]))),
      suppress: (suppressions) =>
        suppressions.length === 0
          ? Effect.void
          : Effect.flatMap(
              keyring.many(
                suppressions.map((suppression) => suppression.accountId)
              ),
              (keys) =>
                query("suppress", () =>
                  db
                    .insert(mailRecipientSuppression)
                    .values(
                      suppressions.map((suppression) =>
                        sealedSuppression(
                          keys.of(suppression.accountId),
                          suppression
                        )
                      )
                    )
                    .onConflictDoNothing()
                )
            ).pipe(Effect.asVoid),
    });
  })
);
