import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { effectiveEdge } from "../../src/store/visible";
import { execute, rows, storeLayer } from "../support/test-store";

const ORG = "org_visible_rejections";
const REJECTIONS = 5000;
const PLAN_INDENT = /^[\s>-]+/;

const seedEdges = (
  values: ReadonlyArray<readonly [string, string, string, number]>
) =>
  Effect.forEach(values, ([from, to, tier, seq]) =>
    execute(sql`insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, seq)
      values (${ORG}, decode(md5(${`${from}>${to}:${tier}`}), 'hex'), ${from}, ${to}, 'fixes', 'cluster', ${tier}, 1, 'log', 'per_ana', ${seq})`)
  );

const effective = sql`select g.from_ref || '>' || g.to_ref as pair from ledger.edges g
  where g.org_id = ${ORG} and g.until_seq is null and ${effectiveEdge("g", REJECTIONS * 2)}
  order by g.seq`;

it.live(storeLayer())("effective edges", (test) => {
  test.effect(
    "with many rejections in one org, each pair probe narrows by both pair columns, both ways",
    () =>
      Effect.gen(function* () {
        yield* execute(sql`insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, seq)
          select ${ORG}, decode(md5(i::text), 'hex'), 'pr:' || i, 'ticket:' || i, 'fixes', 'cluster', 'rejected', 1, 'log', 'per_ana', i
          from generate_series(1, ${REJECTIONS}) i`);
        yield* seedEdges([
          ["pr:7", "ticket:7", "extracted", REJECTIONS + 1],
          ["ticket:8", "pr:8", "asserted", REJECTIONS + 2],
          ["ticket:9", "pr:9", "confirmed", REJECTIONS + 3],
          ["pr:9", "ticket:8", "extracted", REJECTIONS + 4],
        ]);
        yield* execute(sql`analyze ledger.edges`);

        expect(
          (yield* rows<{ pair: string }>(effective)).map(({ pair }) => pair)
        ).toEqual(["ticket:9>pr:9", "pr:9>ticket:8"]);

        const plan = (yield* rows<{ "QUERY PLAN": string }>(
          sql`explain (costs off) ${effective}`
        )).map((row) => row["QUERY PLAN"].replace(PLAN_INDENT, ""));
        expect(
          plan.filter((line) => line.includes("edges_rejected_pair_idx"))
        ).toEqual([
          "Index Scan using edges_rejected_pair_idx on edges rejected",
          "Index Scan using edges_rejected_pair_idx on edges rejected_1",
        ]);
        expect(plan).toContain(
          "Index Cond: ((org_id = g.org_id) AND (from_ref = g.from_ref) AND (to_ref = g.to_ref))"
        );
        expect(plan).toContain(
          "Index Cond: ((org_id = g.org_id) AND (from_ref = g.to_ref) AND (to_ref = g.from_ref))"
        );
      })
  );
});
