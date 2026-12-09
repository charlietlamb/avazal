import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import {
  type EvidenceQuote,
  LinkEvidence,
  type LinkRef,
} from "../../schema/link";
import type { EventBody } from "../../store/event-body";
import { EventRow, eventColumns } from "../../store/event-columns";
import { openEvent } from "../../store/event-reader";
import { linkKey } from "../../store/event-version";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { type Audience, visible } from "../../store/visible";
import { winningAssertion } from "../current-view";
import { LogRow } from "../log-row";

interface Scope extends Audience {
  readonly asOfSeq: number;
  readonly orgId: string;
}

const Cited = Schema.Struct({ evidence: Schema.Array(LinkEvidence) });
const LogEvidence = Schema.Struct({
  ...LogRow.pick("linkerVersion", "op", "seq", "tier").fields,
  ...Cited.fields,
});

const citedOf = (db: LedgerReader, { orgId, asOfSeq }: Scope, link: LinkRef) =>
  select(
    db,
    Cited,
    sql`select evidence from ledger.link_log
      where org_id = ${orgId} and key = ${linkKey(link.from, link.to, link.rel)}
        and op = 'assert' and seq <= ${asOfSeq}
      order by seq desc limit 1`
  ).pipe(Effect.map((rows) => rows[0]?.evidence ?? []));

export const citedForEdge = (
  db: LedgerReader,
  { orgId, asOfSeq }: Scope,
  key: string
) =>
  select(
    db,
    LogEvidence,
    sql`select seq, op, tier, linker_version as "linkerVersion", evidence from ledger.link_log
      where org_id = ${orgId} and key = ${Buffer.from(key, "hex")} and seq <= ${asOfSeq}`
  ).pipe(Effect.map((rows) => winningAssertion(rows)?.evidence ?? []));

const readable = (db: LedgerDb, scope: Scope, ids: string[]) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(scope, scope.asOfSeq)} from ledger.events e
      where e.id = any(${textArray(ids)}) and ${visible(scope, scope.asOfSeq)}`
  );

export const quoteOf = (body: EventBody, item: LinkEvidence) => {
  const quote =
    item.span &&
    (item.field === "text" ? body.text : body.title)?.slice(
      item.span.start,
      item.span.end
    );
  return quote ? { quote } : {};
};

export const readEvidence = (db: LedgerDb, scope: Scope, link: LinkRef) =>
  Effect.gen(function* () {
    const cited = yield* citedOf(db, scope, link);
    const rows = yield* readable(db, scope, [
      ...new Set(cited.map((item) => item.eventId)),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return yield* Effect.forEach(cited, (item) => {
      const row = byId.get(item.eventId);
      const unavailable = {
        _tag: "unavailable",
        eventId: item.eventId,
      } as const;
      return row === undefined
        ? Effect.succeed<EvidenceQuote>(unavailable)
        : Effect.map(openEvent(row, "detailed"), (opened) =>
            Option.match(opened, {
              onNone: (): EvidenceQuote => unavailable,
              onSome: ({ body }): EvidenceQuote => ({
                _tag: "quoted",
                eventId: item.eventId,
                ...(item.field ? { field: item.field } : {}),
                ...quoteOf(body, item),
              }),
            })
          );
    });
  });
