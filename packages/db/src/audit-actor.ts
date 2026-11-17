import { AuditActor } from "@avazal/schema/audit/audit-event";
import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Database } from "./client";

type Db = typeof Database.Service;
type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
const encodeActor = Schema.encodeSync(AuditActor);

export const withAuditActor = <A>(
  db: Db,
  actor: typeof AuditActor.Type,
  use: (transaction: Transaction) => Promise<A>
) =>
  db.transaction(async (transaction) => {
    await transaction.execute(
      sql`select set_config('avazal.audit_actor', ${JSON.stringify(encodeActor(actor))}, true)`
    );
    return use(transaction);
  });
