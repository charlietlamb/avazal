import { bytea, int4Array } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";

export const sealed = (name: string) => bytea(name);

export const lookup = (name: string) => bytea(name);

export const searchTerms = () =>
  int4Array("search_terms").notNull().default(sql`'{}'::int4[]`);
