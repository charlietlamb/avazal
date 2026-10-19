import { mailOutbox } from "@avazal/db/schema";
import { isNull, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

export const freeToSend = (outboxId: PgColumn): SQL | undefined =>
  or(
    isNull(outboxId),
    sql`exists (select 1 from ${mailOutbox} where ${mailOutbox.id} = ${outboxId} and ${mailOutbox.status} in ('failed', 'cancelled'))`
  );
