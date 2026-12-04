import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Context } from "effect";

export class SealedDatabase extends Context.Tag(
  "@avazal/crypto/SealedDatabase"
)<SealedDatabase, NodePgDatabase<Record<string, unknown>>>() {}
