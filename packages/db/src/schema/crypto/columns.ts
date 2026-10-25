import { sql } from "drizzle-orm";
import { customType, integer } from "drizzle-orm/pg-core";

export const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) =>
    Buffer.from(value.buffer, value.byteOffset, value.length),
  fromDriver: (value) => new Uint8Array(value),
});

export const sealed = (name: string) => bytea(name);

export const lookup = (name: string) => bytea(name);

export const searchTerms = () =>
  integer("search_terms").array().notNull().default(sql`'{}'::int4[]`);
