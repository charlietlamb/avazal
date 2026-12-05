import { ledgerChannelScope, ledgerScope } from "@avazal/crypto/scopes/scope";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb } from "./ledger-db";
import { selectOne } from "./store-call";

const Generation = Schema.Struct({ generation: Schema.Number });

export const channelGeneration = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  target: string
) =>
  selectOne(
    db,
    Generation,
    sql`select generation from ledger.source_targets
      where org_id = ${orgId} and source_id = ${sourceId} and target = ${target}`
  ).pipe(Effect.map(Option.map(({ generation }) => generation)));

export const channelKeyScope = (
  orgId: string,
  sourceId: string,
  target: string | undefined,
  generation: number | undefined
) =>
  target !== undefined && generation !== undefined
    ? ledgerChannelScope(orgId, sourceId, target, generation)
    : ledgerScope(orgId, sourceId, target);
