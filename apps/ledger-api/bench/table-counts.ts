import { Effect } from "effect";
import type pg from "pg";

const TABLES = [
  "events",
  "edges",
  "work_items",
  "work_members",
  "asks",
  "inbox_marks",
  "identities",
  "link_log",
  "identity_log",
  "current_versions",
  "usage",
  "deliveries",
] as const;

export const tableCounts = (pool: pg.Pool) =>
  Effect.promise(async () => {
    const { rows } = await pool.query(
      TABLES.map(
        (table) =>
          `select '${table}' as t, count(*)::int as n from ledger.${table}`
      ).join(" union all ")
    );
    return Object.fromEntries(rows.map((row) => [row.t, row.n]));
  });
