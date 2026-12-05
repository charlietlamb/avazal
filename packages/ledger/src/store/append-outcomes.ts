import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { currentEventIds } from "../intake/versions/current-event-ids";
import type { RejectReason } from "../schema/events-write";
import type { AppendMode } from "./append-request";
import { erasureCovers } from "./erasure";
import { Instant } from "./event-columns";
import type { LedgerTx } from "./ledger-db";
import { textArray } from "./pg-array";
import type { PreparedEvent } from "./prepare-event";
import { rowsOf } from "./store-call";

const targetGeneration = sql`x.generation = (
  select t.generation from ledger.source_targets t
  where t.org_id = x.org_id and t.source_id = x.source_id and t.target = x.key)`;

const Stored = Schema.Struct({
  id: Schema.String,
  logicalId: Schema.String,
  seq: Schema.NumberFromString,
  occurredAt: Instant,
  receivedAt: Instant,
  timeSource: Schema.Literal("occurred", "received"),
});
export type Stored = typeof Stored.Type;

export type Outcome =
  | { readonly _tag: "created"; readonly id: string }
  | {
      readonly _tag: "duplicate";
      readonly id: string;
      readonly reopens: boolean;
      readonly stored: Stored | undefined;
    }
  | { readonly _tag: "rejected"; readonly reason: RejectReason };

export const rejected = (reason: RejectReason): Outcome => ({
  _tag: "rejected",
  reason,
});

export const sourceEnabled = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string
) => {
  const { rows } = await tx.execute(
    sql`select enabled from ledger.sources where org_id = ${orgId} and id = ${sourceId} for share`
  );
  return (
    rowsOf(Schema.Struct({ enabled: Schema.Boolean }))(rows)[0]?.enabled ===
    true
  );
};

const erasedIds = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  items: readonly PreparedEvent[]
) => {
  const { rows } = await tx.execute(sql`
    select l.logical_id
    from unnest(${textArray(items.map((item) => item.logicalId))}, ${textArray(items.map((item) => item.keyScope))}) as l(logical_id, key_scope)
    where exists (
      select 1 from ledger.erasures x
      where x.org_id = ${orgId} and x.source_id = ${sourceId} and ${erasureCovers(
        { logicalId: sql`l.logical_id`, keyScope: sql`l.key_scope` },
        targetGeneration
      )}
    )`);
  return new Set(
    rowsOf(Schema.Struct({ logical_id: Schema.String }))(rows).map(
      (row) => row.logical_id
    )
  );
};

const storedVersions = async (
  tx: LedgerTx,
  orgId: string,
  items: readonly PreparedEvent[]
) => {
  const { rows } = await tx.execute(
    sql`select id, logical_id as "logicalId", seq, occurred_at as "occurredAt", received_at as "receivedAt", time_source as "timeSource" from ledger.events where org_id = ${orgId} and logical_id = any(${textArray([...new Set(items.map((item) => item.logicalId))])})`
  );
  const known = new Map<string, Map<string, Stored>>();
  for (const row of rowsOf(Stored)(rows)) {
    const versions = known.get(row.logicalId) ?? new Map<string, Stored>();
    known.set(row.logicalId, versions.set(row.id, row));
  }
  return known;
};

const sameHead = (item: PreparedEvent, current: ReadonlyMap<string, string>) =>
  (current.get(item.logicalId) ?? null) === item.expects;

const conflictsWithHead = (
  mode: AppendMode,
  item: PreparedEvent,
  current: ReadonlyMap<string, string>
) =>
  (mode === "live" && current.has(item.logicalId)) ||
  ((mode === "replay" || item.expects !== undefined) &&
    !sameHead(item, current));

const canReopen = (
  item: PreparedEvent,
  current: ReadonlyMap<string, string>,
  batch: ReadonlyMap<string, string>,
  erased: ReadonlySet<string>
) =>
  item.expects !== undefined &&
  sameHead(item, current) &&
  current.get(item.logicalId) !== item.id &&
  !item.replayBlocked &&
  !batch.has(item.logicalId) &&
  !erased.has(item.logicalId);

export const classify = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  mode: AppendMode,
  items: readonly PreparedEvent[],
  refusals: ReadonlyMap<string, RejectReason>
) => {
  const erased = await erasedIds(tx, orgId, sourceId, items);
  const known = await storedVersions(tx, orgId, items);
  const current = await currentEventIds(
    tx,
    orgId,
    items.map((item) => item.logicalId)
  );
  const batch = new Map<string, string>();
  return items.map((item): Outcome => {
    const refusal = item.delivery && refusals.get(item.delivery.id);
    if (refusal) {
      return rejected(refusal);
    }
    if (item.delivery !== undefined && erased.has(item.logicalId)) {
      return rejected("erased");
    }
    const stored = known.get(item.logicalId)?.get(item.id);
    if (stored !== undefined) {
      const reopens = canReopen(item, current, batch, erased);
      if (reopens) {
        batch.set(item.logicalId, item.id);
      }
      return { _tag: "duplicate", id: item.id, reopens, stored };
    }
    if (erased.has(item.logicalId)) {
      return rejected("erased");
    }
    if (batch.get(item.logicalId) === item.id) {
      return {
        _tag: "duplicate",
        id: item.id,
        reopens: false,
        stored: undefined,
      };
    }
    if (
      item.replayBlocked ||
      batch.has(item.logicalId) ||
      conflictsWithHead(mode, item, current)
    ) {
      return rejected("conflict");
    }
    batch.set(item.logicalId, item.id);
    return { _tag: "created", id: item.id };
  });
};
