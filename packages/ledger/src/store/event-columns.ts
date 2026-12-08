import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { MAX_REFS } from "../schema/envelope";
import type { Position } from "./cursor";
import {
  type Audience,
  appliedIdentity,
  effectiveEdge,
  liveAt,
  visibleRef,
} from "./visible";

export const Instant = Schema.DateFromString;

export const microsOf = (column: SQL) =>
  sql`(extract(epoch from ${column}) * 1000000)::int8`;

export const atMicros = (micros: number) =>
  sql`(timestamptz 'epoch' + ${micros}::int8 * interval '1 microsecond')`;

export const Nullable = <A, I, R>(value: Schema.Schema<A, I, R>) =>
  Schema.optionalWith(value, { nullable: true });

const RefRow = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  tier: Schema.String,
  basis: Schema.String,
  confidence: Nullable(Schema.Number),
});

export const EventRow = Schema.Struct({
  id: Schema.String,
  seq: Schema.NumberFromString,
  org_id: Schema.String,
  source_id: Schema.String,
  logical_id: Schema.String,
  type: Schema.String,
  subject: Schema.String,
  actor: Nullable(Schema.String),
  person: Nullable(Schema.String),
  occurred_at: Instant,
  occurred_micros: Schema.NumberFromString,
  received_at: Instant,
  time_source: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
  refs: Schema.Array(RefRow),
});
export type EventRow = typeof EventRow.Type;

const person = (asOfSeq: number) => sql`(
  select i.person_id from ledger.identities i
  where i.org_id = e.org_id and i.actor = e.actor and ${appliedIdentity(asOfSeq)}
)`;

export const refsOf = (audience: Audience, asOfSeq: number) => sql`coalesce((
  select jsonb_agg(jsonb_build_object('from', g.from_ref, 'to', g.to_ref, 'rel', g.rel, 'tier', g.tier, 'basis', g.basis, 'confidence', g.confidence) order by g.seq, g.to_ref)
  from (
    select g.* from (
      select g.* from ledger.edges g where g.org_id = e.org_id and g.from_ref = e.id and ${liveAt("g", asOfSeq)}
      union
      select g.* from ledger.edges g where g.org_id = e.org_id and g.event_id = e.id and ${liveAt("g", asOfSeq)}
      union
      select g.* from ledger.edges g where g.org_id = e.org_id and g.from_ref = e.subject and g.tier = 'inferred' and ${liveAt("g", asOfSeq)}
    ) g
    where ${effectiveEdge("g", asOfSeq)}
      and ((g.from_ref = e.id and ${visibleRef(audience, asOfSeq, sql`g.to_ref`)})
        or (g.from_ref <> e.id and ${visibleRef(audience, asOfSeq, sql`g.from_ref`)}))
    order by g.seq, g.to_ref
    limit ${MAX_REFS}
  ) g
), '[]'::jsonb)`;

const columnsWith = (refs: SQL, asOfSeq: number): SQL =>
  sql`e.id, e.seq, e.org_id, e.source_id, e.logical_id, e.type, e.subject, e.actor,
    e.occurred_at, ${microsOf(sql`e.occurred_at`)} as occurred_micros, e.received_at, e.time_source, e.body,
    ${person(asOfSeq)} as person, ${refs} as refs`;

export const eventColumns = (audience: Audience, asOfSeq: number): SQL =>
  columnsWith(refsOf(audience, asOfSeq), asOfSeq);

export const bareEventColumns = (asOfSeq: number): SQL =>
  columnsWith(sql`'[]'::jsonb`, asOfSeq);

export const newestFirst = sql`e.occurred_at desc, e.id desc`;

export const keysetBefore = (at: SQL, id: SQL, position: Position) =>
  sql`(${at}, ${id}) < (${atMicros(position.micros)}, ${position.id})`;

export const olderThan = (position: Position) =>
  keysetBefore(sql`e.occurred_at`, sql`e.id`, position);
