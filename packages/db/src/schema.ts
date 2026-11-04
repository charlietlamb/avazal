import { is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as exported from "./schema/tables";

export * from "./schema/tables";

type Exported = typeof exported;
type Tables = {
  [K in keyof Exported as Exported[K] extends PgTable ? K : never]: Exported[K];
};

const isTable = (entry: [string, unknown]): entry is [string, PgTable] =>
  is(entry[1], PgTable);

export const schema = Object.fromEntries(
  Object.entries(exported).filter(isTable)
) as Tables;
