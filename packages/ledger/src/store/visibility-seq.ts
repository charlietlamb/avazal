import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { rowsOf } from "./store-call";

export const NEXT_SEQ = sql`nextval('ledger.seq')`;

const Taken = Schema.Struct({ seq: Schema.NullOr(Schema.NumberFromString) });

export const takenSeq = (rows: readonly unknown[]) =>
  rowsOf(Taken)(rows)[0]?.seq ?? 0;
