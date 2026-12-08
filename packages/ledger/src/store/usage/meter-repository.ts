import type { Charge } from "@avazal/jev/jev-meter";
import { sql } from "drizzle-orm";
import { triggerUsage, usage } from "../../db/tables/usage";
import { TRIGGER_USAGE_METER } from "../../schema/usage";
import type { LedgerDb } from "../ledger-db";

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

const usd = (amount: number) => sql`round(${amount}::numeric, 6)`;

const usageTable = (meter: string) =>
  meter === TRIGGER_USAGE_METER ? triggerUsage : usage;

const ofCharge = (charge: Charge, at: number) =>
  sql`org_id = ${charge.account} and day = ${dayOf(at)}::date and meter = ${charge.meter}`;

export const reserveSpend = (
  db: LedgerDb,
  charge: Charge,
  at: number,
  safeguardUsd: number
) =>
  db.transaction(async (tx) => {
    const table = usageTable(charge.meter);
    await tx.execute(sql`
      insert into ${table} (org_id, day, meter)
      values (${charge.account}, ${dayOf(at)}::date, ${charge.meter})
      on conflict do nothing`);
    const { rows } = await tx.execute(sql`
      update ${table} set reserved_usd = reserved_usd + ${usd(charge.usd)}
      where ${ofCharge(charge, at)}
        and spent_usd + reserved_usd + ${usd(charge.usd)} <= coalesce(safeguard_usd, ${safeguardUsd})
      returning 1`);
    return rows.length > 0;
  });

export const settleSpend = (
  db: LedgerDb,
  charge: Charge,
  at: number,
  spentUsd: number
) =>
  db.execute(sql`
    update ${usageTable(charge.meter)}
    set reserved_usd = greatest(reserved_usd - ${usd(charge.usd)}, 0),
      spent_usd = spent_usd + ${usd(spentUsd)},
      quantity = quantity + ${spentUsd > 0 ? 1 : 0}
    where ${ofCharge(charge, at)}`);
