import { sql } from "drizzle-orm";
import { type DateTime, Effect, Option, type Redacted, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { select, selectOne, storeCall } from "../../store/store-call";
import { rotateSecrets } from "../schemes/signing-secrets";
import {
  type SourcePatch,
  type SourceSummary,
  SourceSummaryRow,
} from "./source-record";
import { openSecrets, sealSecrets } from "./source-repository";

const toSummary = (row: typeof SourceSummaryRow.Type): SourceSummary => ({
  ...row,
  mapping: row.mapping ?? undefined,
});

export const listSources = (db: LedgerDb, orgId: string) =>
  Effect.map(
    select(
      db,
      SourceSummaryRow,
      sql`select id, kind, name, enabled, mapping from ledger.sources where org_id = ${orgId} order by created_at, id`
    ),
    (rows) => rows.map(toSummary)
  );

export const patchSource = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  patch: SourcePatch
) =>
  Effect.map(
    selectOne(
      db,
      SourceSummaryRow,
      sql`update ledger.sources
        set name = coalesce(${patch.name ?? null}, name),
          mapping = coalesce(${patch.mapping === undefined ? null : JSON.stringify(patch.mapping)}::jsonb, mapping),
          enabled = coalesce(${patch.enabled ?? null}, enabled)
        where org_id = ${orgId} and id = ${sourceId}
        returning id, kind, name, enabled, mapping`
    ),
    Option.map(toSummary)
  );

const SealedRow = Schema.Struct({
  secrets: Schema.NullOr(Schema.Uint8ArrayFromSelf),
});

const swapSecret = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  fresh: Redacted.Redacted<string>,
  now: DateTime.Utc
) =>
  Effect.gen(function* () {
    const current = yield* selectOne(
      db,
      SealedRow,
      sql`select secrets from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
    );
    if (Option.isNone(current)) {
      return "missing" as const;
    }
    const held =
      current.value.secrets === null
        ? []
        : yield* openSecrets(orgId, sourceId, current.value.secrets);
    const sealed = yield* sealSecrets(
      orgId,
      sourceId,
      rotateSecrets(held, fresh, now)
    );
    const swapped = yield* storeCall(async () => {
      const { rows } = await db.execute(sql`
        update ledger.sources set secrets = ${sealed}
        where org_id = ${orgId} and id = ${sourceId} and secrets is not distinct from ${current.value.secrets}
        returning id`);
      return rows.length > 0;
    });
    return swapped ? ("swapped" as const) : ("contended" as const);
  });

export const rotateStoredSecret = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  fresh: Redacted.Redacted<string>,
  now: DateTime.Utc
) =>
  swapSecret(db, orgId, sourceId, fresh, now).pipe(
    Effect.repeat({ until: (outcome) => outcome !== "contended" }),
    Effect.map((outcome) => outcome === "swapped")
  );
