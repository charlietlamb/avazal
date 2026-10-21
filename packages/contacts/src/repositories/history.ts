import { contactInteraction } from "@avazal/db/schema";
import { Interaction } from "@avazal/schema/contacts";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Schema } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import type { Db, Owner } from "./interactions";

const decodeInteraction = Schema.decodeUnknownSync(
  Schema.typeSchema(Interaction)
);

export const historyOf = async (
  db: Db,
  owner: Owner,
  addresses: readonly string[]
): Promise<ReadonlyMap<string, readonly ObservedInteraction[]>> => {
  const rows = await db
    .select()
    .from(contactInteraction)
    .where(
      and(
        eq(contactInteraction.organizationId, owner.organizationId),
        eq(contactInteraction.userId, owner.userId),
        inArray(contactInteraction.address, [...addresses])
      )
    )
    .orderBy(asc(contactInteraction.at));
  const history = new Map<string, ObservedInteraction[]>();
  for (const row of rows) {
    const interaction = decodeInteraction({
      _tag: row.kind,
      at: row.at,
      address: row.address,
      sourceId: row.sourceId,
      ...(row.threadId === null ? {} : { threadId: row.threadId }),
      ...(row.latencyMinutes === null
        ? {}
        : { latencyMinutes: row.latencyMinutes }),
    });
    const entry = { interaction, bulk: row.bulk, displayName: row.displayName };
    const list = history.get(row.address);
    if (list) {
      list.push(entry);
    } else {
      history.set(row.address, [entry]);
    }
  }
  return history;
};
