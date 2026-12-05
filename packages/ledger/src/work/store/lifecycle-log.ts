import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import { openBody } from "../../store/event-body";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import type { Logged } from "../types";
import { type Run, txRows } from "./tx-rows";

const LoggedRow = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  type: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

const WORK_PREFIX = "work:";
const TYPE_PREFIX = "avazal.work.";

const stringsAt = (data: unknown, key: string) => {
  const value = (data as Record<string, unknown> | undefined)?.[key];
  return (Array.isArray(value) ? value : [value]).filter(
    (entry): entry is string => typeof entry === "string"
  );
};

export const loggedItems = async (
  tx: LedgerTx,
  run: Run,
  orgId: string,
  ids: readonly string[]
) => {
  const rows = await txRows(
    tx,
    LoggedRow,
    sql`select e.id, e.subject, e.type, e.body from ledger.events e
      where e.org_id = ${orgId} and e.subject = any(${textArray(ids.map((id) => `${WORK_PREFIX}${id}`))})
        and starts_with(e.type, ${TYPE_PREFIX})
      order by e.seq`
  );
  const logged = new Map<string, Logged>();
  const dataOf = async (row: typeof LoggedRow.Type) =>
    Option.getOrUndefined(await run(openBody(orgId, row.id, row.body)))?.data;
  for (const row of rows) {
    const workId = row.subject.slice(WORK_PREFIX.length);
    switch (row.type.slice(TYPE_PREFIX.length)) {
      case "opened":
      case "reopened":
        logged.set(workId, { state: "open" });
        break;
      case "closed":
        logged.set(workId, { state: "closed" });
        break;
      case "merged":
        for (const from of stringsAt(await dataOf(row), "from")) {
          logged.set(from, { state: "merged", mergedInto: workId });
        }
        break;
      case "split":
        for (const part of stringsAt(await dataOf(row), "parts")) {
          if (logged.get(part)?.mergedInto === workId) {
            logged.set(part, { state: "open" });
          }
        }
        break;
      default:
        break;
    }
  }
  return logged;
};
