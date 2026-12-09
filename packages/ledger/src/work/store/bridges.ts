import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { WORK_REQUEST } from "../../links/extract/work-request";
import { bridgeTiers, LinkTier } from "../../schema/tier";
import { Nullable } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { effectiveEdge, liveAt, probe, wholeOrg } from "../../store/visible";
import { lostHeadClaim } from "./head-claims";
import { partOfOf } from "./members-read";
import { txRows } from "./tx-rows";

export const LinkEdge = Schema.Struct({
  key: Schema.String,
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  tier: LinkTier,
  confidence: Nullable(Schema.Number),
  seq: Schema.NumberFromString,
});
export type LinkEdge = typeof LinkEdge.Type;

export interface EdgeScope {
  readonly classes: readonly string[];
  readonly tiers: readonly string[];
  readonly workRequests?: true;
}

const JOINING = [...bridgeTiers, "auto"];

export const CLUSTER: EdgeScope = {
  classes: ["cluster"],
  tiers: JOINING,
};
export const SHARED: EdgeScope = {
  classes: ["shared"],
  tiers: JOINING,
  workRequests: true,
};
export const AUTO_CLUSTER: EdgeScope = {
  classes: ["cluster"],
  tiers: ["auto"],
};

export const endpoint = (column: "from_ref" | "to_ref") =>
  sql`coalesce((select v.subject from ledger.events v where v.org_id = g.org_id and v.id = g.${sql.raw(column)}), g.${sql.raw(column)})`;

const refOnlyCommit = (orgId: string, asOfSeq: number, ref: SQL) =>
  sql`(${ref} like 'github:%/commit/%' and not exists (select 1 from ledger.events e where e.org_id = ${orgId} and e.subject = ${ref} and e.seq <= ${asOfSeq}))`;

const bridgeEnd = (orgId: string, asOfSeq: number, ref: SQL) =>
  sql`(${refOnlyCommit(orgId, asOfSeq, ref)} or ${probe.visibleEntityEndpoint(wholeOrg(orgId), asOfSeq, ref)})`;

export const edgesAround = (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  scope: EdgeScope,
  subjects: readonly string[]
) =>
  txRows(
    tx,
    LinkEdge,
    sql`
    with refs as materialized (
      select unnest(${textArray(subjects)}) as ref
      union
      select e.id from ledger.events e where e.org_id = ${orgId} and e.subject = any(${textArray(subjects)})
    ), candidates as (
      select g.* from ledger.edges g
      where g.org_id = ${orgId} and ${liveAt("g", asOfSeq)} and g.from_ref = any(array(select ref from refs))
      union
      select g.* from ledger.edges g
      where g.org_id = ${orgId} and ${liveAt("g", asOfSeq)} and g.to_ref = any(array(select ref from refs))
    )
    select * from (
      select encode(g.key, 'hex') as key, ${endpoint("from_ref")} as "from", ${endpoint("to_ref")} as "to", g.rel, g.tier, g.confidence, g.seq::text as seq
      from candidates g
      where ${effectiveEdge("g", asOfSeq)}
        and ((g.rel_class = any(${textArray(scope.classes)}) and g.tier = any(${textArray(scope.tiers)}))
          ${scope.workRequests ? sql`or (g.rel = 'mentions' and g.tier = 'extracted' and g.basis = ${WORK_REQUEST})` : sql.empty()})
        and ${bridgeEnd(orgId, asOfSeq, sql`g.from_ref`)} and ${bridgeEnd(orgId, asOfSeq, sql`g.to_ref`)}
        and not ${lostHeadClaim((alias) => liveAt(alias, asOfSeq))}
    ) x
    where x."from" <> x."to" and (x."from" = any(${textArray(subjects)}) or x."to" = any(${textArray(subjects)}))
    order by x.key`
  );

const groupsOf = (
  subjects: readonly string[],
  works: ReadonlyMap<string, string>,
  links: readonly LinkEdge[]
) => {
  const parent = new Map(
    subjects.map((subject) => [subject, works.get(subject) ?? subject])
  );
  const find = (node: string): string => {
    const up = parent.get(node) ?? node;
    return up === node ? node : find(up);
  };
  for (const link of links) {
    parent.set(find(link.from), find(link.to));
  }
  return find;
};

export const withoutSpreadAuto = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  edges: readonly LinkEdge[]
) => {
  const sources = [
    ...new Set(
      edges.filter((edge) => edge.tier === "auto").map((edge) => edge.from)
    ),
  ];
  if (sources.length === 0) {
    return [...edges];
  }
  const around = await edgesAround(tx, orgId, asOfSeq, AUTO_CLUSTER, sources);
  const targets = [...new Set(around.map((edge) => edge.to))];
  const among = new Set(targets);
  const joined = (
    await edgesAround(tx, orgId, asOfSeq, CLUSTER, targets)
  ).filter((edge) => among.has(edge.from) && among.has(edge.to));
  const groupOf = groupsOf(targets, await partOfOf(tx, orgId, targets), joined);
  const spread = new Map<string, Set<string>>();
  for (const edge of around) {
    spread.set(
      edge.from,
      (spread.get(edge.from) ?? new Set()).add(groupOf(edge.to))
    );
  }
  return edges.filter(
    (edge) => edge.tier !== "auto" || (spread.get(edge.from)?.size ?? 0) <= 1
  );
};
