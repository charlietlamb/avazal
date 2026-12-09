import { sql } from "drizzle-orm";
import type { LedgerDb } from "../../store/ledger-db";
import { storeCall } from "../../store/store-call";

interface BrokenFire {
  readonly destination: string;
  readonly orgId: string;
  readonly triggerId: string;
}

const prefixOf = ({ destination }: BrokenFire) => `${destination}:`;

const trigger = ({ orgId, triggerId }: BrokenFire) =>
  sql`org_id = ${orgId} and id = ${triggerId}`;

export const markBroken = (db: LedgerDb, fire: BrokenFire, reason: string) => {
  const key = `${prefixOf(fire)}${reason}`;
  return storeCall(
    async () =>
      (
        await db.execute(sql`
          update ledger.triggers set broken = array_append(broken, ${key})
          where ${trigger(fire)} and not (${key} = any(broken))
          returning id`)
      ).rows.length > 0
  );
};

export const clearBroken = (db: LedgerDb, fire: BrokenFire) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.triggers
      set broken = array(select k from unnest(broken) k where not starts_with(k, ${prefixOf(fire)}))
      where ${trigger(fire)}
        and exists (select 1 from unnest(broken) k where starts_with(k, ${prefixOf(fire)}))`)
  );
