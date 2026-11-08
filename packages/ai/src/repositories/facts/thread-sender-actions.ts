import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { senderOverride } from "@avazal/db/schema";
import { and, eq, or } from "drizzle-orm";
import { Effect } from "effect";
import { SenderOverrides } from "../sealing/sealed-tables";

type Db = typeof Database.Service;

export const overrideKey = (accountId: string, email: string) =>
  `${accountId}/${email.toLowerCase()}`;

export interface ThreadSender {
  readonly accountId: string;
  readonly sender: string | null;
}

export const senderActions = (
  db: Db,
  sealed: SealedTablesShape,
  senders: readonly ThreadSender[]
) =>
  Effect.gen(function* () {
    const pairs = [
      ...new Map(
        senders.flatMap(({ accountId, sender }) =>
          sender === null
            ? []
            : [[overrideKey(accountId, sender), { accountId, sender }] as const]
        )
      ).values(),
    ];
    if (pairs.length === 0) {
      return new Map<string, unknown>();
    }
    const matches = yield* Effect.forEach(pairs, ({ accountId, sender }) =>
      Effect.map(
        sealed.lookup(SenderOverrides, "senderLookup", accountId, sender),
        (isSender) => and(eq(senderOverride.accountId, accountId), isSender)
      )
    );
    const rows = yield* Effect.promise(() =>
      db
        .select({
          accountId: senderOverride.accountId,
          senderEmail: senderOverride.senderEmail,
          senderLookup: senderOverride.senderLookup,
          action: senderOverride.action,
        })
        .from(senderOverride)
        .where(or(...matches))
    );
    const opened = yield* sealed.open(SenderOverrides, rows);
    return new Map(
      opened.map((row) => [
        overrideKey(row.accountId, row.senderEmail),
        row.action,
      ])
    );
  });
