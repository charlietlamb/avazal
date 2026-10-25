import { contactInteraction, mailThread } from "@avazal/db/schema";
import { Interaction } from "@avazal/schema/contacts";
import { and, eq, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import { byAddressChunks, interactionIsWithOneOf } from "./addresses";
import type { Db, Owner, Sealed } from "./interactions";
import { ContactInteractions } from "./sealed-tables";

const decodeInteraction = Schema.decodeUnknownSync(
  Schema.typeSchema(Interaction)
);

export const historyOf = async (
  db: Db,
  sealed: Sealed,
  owner: Owner,
  addresses: readonly string[]
): Promise<ReadonlyMap<string, readonly ObservedInteraction[]>> => {
  const rows = await byAddressChunks(addresses, async (chunk) =>
    sealed.open(
      ContactInteractions,
      await db
        .select()
        .from(contactInteraction)
        .where(
          and(
            eq(contactInteraction.organizationId, owner.organizationId),
            eq(contactInteraction.userId, owner.userId),
            await interactionIsWithOneOf(sealed, owner.organizationId, chunk)
          )
        )
    )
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
};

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
