import { contactInteraction, mailThread } from "@avazal/db/schema";
import { Interaction } from "@avazal/schema/contacts/contacts";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import { byAddressChunks, interactionIsWithOneOf } from "./addresses";
import { ContactInteractions } from "./sealing/sealed-tables";
import type { Db, Owner, Sealed } from "./types";

const decodeInteraction = Schema.decodeUnknownSync(
  Schema.typeSchema(Interaction)
);

export const historyOf = (
  db: Db,
  sealed: Sealed,
  owner: Owner,
  addresses: readonly string[]
): Effect.Effect<ReadonlyMap<string, readonly ObservedInteraction[]>> =>
  Effect.gen(function* () {
    const rows = yield* byAddressChunks(addresses, (chunk) =>
      Effect.gen(function* () {
        const withOneOf = yield* interactionIsWithOneOf(
          sealed,
          owner.organizationId,
          chunk
        );
        const stored = yield* Effect.promise(() =>
          db
            .select()
            .from(contactInteraction)
            .where(
              and(
                eq(contactInteraction.organizationId, owner.organizationId),
                eq(contactInteraction.userId, owner.userId),
                withOneOf
              )
            )
        );
        return yield* sealed.open(ContactInteractions, stored);
      })
    );
    const entries = rows
      .toSorted((a, b) => a.at.getTime() - b.at.getTime())
      .map((row) => ({
        interaction: decodeInteraction({
          _tag: row.kind,
          at: row.at,
          address: row.address,
          sourceId: row.sourceId,
          ...(row.threadId === null ? {} : { threadId: row.threadId }),
          ...(row.latencyMinutes === null
            ? {}
            : { latencyMinutes: row.latencyMinutes }),
        }),
        bulk: row.bulk,
        displayName: row.displayName,
      }));
    return Map.groupBy(entries, (entry) => entry.interaction.address);
  });

export const accountHasHistory = async (
  db: Db,
  owner: Owner,
  accountId: string
) => {
  const rows = await db
    .select({ one: sql`1` })
    .from(contactInteraction)
    .innerJoin(mailThread, eq(mailThread.id, contactInteraction.threadId))
    .where(
      and(
        eq(contactInteraction.organizationId, owner.organizationId),
        eq(contactInteraction.userId, owner.userId),
        eq(mailThread.accountId, accountId)
      )
    )
    .limit(1);
  return rows.length > 0;
};
