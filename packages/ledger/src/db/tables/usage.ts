import { oneOf } from "@avazal/accounts/tables/columns";
import { bigint, date, numeric, primaryKey, text } from "drizzle-orm/pg-core";
import { Meter, TRIGGER_USAGE_METER } from "../../schema/usage";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

const usd = (name: string) => numeric(name, { precision: 14, scale: 6 });

const spendColumns = () => ({
  orgId: orgId(),
  day: date("day").notNull(),
  meter: text("meter").notNull(),
  quantity: bigint("quantity", { mode: "number" }).notNull().default(0),
  reservedUsd: usd("reserved_usd").notNull().default("0"),
  spentUsd: usd("spent_usd").notNull().default("0"),
  safeguardUsd: usd("safeguard_usd"),
});

export const usage = ledger.table(
  "usage",
  { ...spendColumns(), cap: numeric("cap") },
  (table) => [
    primaryKey({ columns: [table.orgId, table.day, table.meter] }),
    oneOf("usage_meter_check", table.meter, Meter.literals),
  ]
);

export const triggerUsage = ledger.table(
  "trigger_usage",
  spendColumns(),
  (table) => [
    primaryKey({ columns: [table.orgId, table.day, table.meter] }),
    oneOf("trigger_usage_meter_check", table.meter, [TRIGGER_USAGE_METER]),
  ]
);
