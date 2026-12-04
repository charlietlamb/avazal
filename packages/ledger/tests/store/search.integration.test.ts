import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { live, minutesAgo, note } from "../support/notes";
import {
  append,
  createdIds,
  execute,
  rows,
  search,
  seedNotes,
  seedSource,
  storeLayer,
} from "../support/test-store";

const ORG = "org_search";
const SOURCE = "src_search";
const FRESH = 2000;
const HEAD_MATCHES = 5;
const OLD_MATCHES = 1500;

const ids = (page: { items: ReadonlyArray<{ id: string }> }) =>
  page.items.map((item) => item.id);

it.live(storeLayer())("event store search", (test) => {
  test.effect("every returned ref carries its tier and basis", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      yield* append(
        ORG,
        live(SOURCE, [
          note("ref", {
            title: "deploy lantern",
            refs: [{ to: "ticket:9", rel: "fixes" }],
          }),
        ])
      );
      const found = yield* search(ORG, { query: "lantern" });
      expect(found.items.map((item) => item.refs)).toEqual([
        [
          expect.objectContaining({
            to: "ticket:9",
            rel: "fixes",
            tier: "asserted",
            basis: "writer",
          }),
        ],
      ]);
    })
  );

  test.effect("a blind-hash match whose text lacks the word is dropped", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      const [real, forged] = createdIds(
        yield* append(
          ORG,
          live(SOURCE, [
            note("real", { title: "quartz harbour" }),
            note("forged", { title: "plain words" }),
          ])
        )
      );
      yield* execute(
        sql`update ledger.events set search_terms = (select search_terms from ledger.events where org_id = ${ORG} and id = ${real}) where org_id = ${ORG} and id = ${forged}`
      );
      const found = yield* search(ORG, { query: "quartz" });
      expect(ids(found)).toEqual([real ?? ""]);
    })
  );
});

it.live(storeLayer(1))("event store search under a forced time box", (test) => {
  const seed = Effect.gen(function* () {
    yield* seedSource(ORG, SOURCE);
    const fresh = Array.from({ length: FRESH }, (_, n) =>
      note(`fresh-${n}`, {
        title:
          n % (FRESH / HEAD_MATCHES) === 0 ? `fresh ${n} common` : `fresh ${n}`,
        occurredAt: minutesAgo(n),
      })
    );
    const old = Array.from({ length: OLD_MATCHES }, (_, n) =>
      note(`old-${n}`, {
        title: `old ${n} common`,
        occurredAt: minutesAgo(FRESH + 10 + n),
        type: n % 50 === 0 ? "pr.merged" : "note.added",
      })
    );
    yield* seedNotes(ORG, SOURCE, [...fresh, ...old]);
    yield* execute(sql`analyze ledger.events`);
    return yield* rows<{ id: string }>(sql`
      select e.id from ledger.events e
      where e.org_id = ${ORG} and e.subject like 'note:%'
        and (e.subject like 'note:old-%' or e.subject in (${sql.join(
          fresh
            .filter((item) => item.event.title.endsWith("common"))
            .map((item) => sql`${item.event.subject}`),
          sql`, `
        )}))
      order by e.occurred_at desc, e.id desc`);
  });

  test.effect(
    "a common-term tail times out, returns a prefix and pages on losslessly",
    () =>
      Effect.gen(function* () {
        const exact = (yield* seed).map((row) => row.id);
        expect(exact).toHaveLength(HEAD_MATCHES + OLD_MATCHES);

        const first = yield* search(ORG, { query: "common", limit: 20 });
        expect(first.older).toBe("truncated");
        expect(ids(first)).toEqual(exact.slice(0, HEAD_MATCHES));
        expect(first.nextCursor).not.toBeNull();

        const all = [...ids(first)];
        let cursor = first.nextCursor;
        for (let page = 0; cursor !== null && page < 1000; page++) {
          const next = yield* search(ORG, {
            query: "common",
            limit: 20,
            cursor,
          });
          all.push(...ids(next));
          cursor = next.nextCursor;
        }
        expect(cursor).toBeNull();
        expect(all).toEqual(exact);
      })
  );

  test.effect("the type-prefix filter plans on the type index", () =>
    Effect.gen(function* () {
      const plan = yield* rows<{ "QUERY PLAN": string }>(sql`
        explain select e.id from ledger.events e
        where e.org_id = ${ORG} and e.type like ${"pr.%"}
        order by e.occurred_at desc, e.id desc limit 21`);
      expect(plan.map((row) => row["QUERY PLAN"]).join("\n")).toContain(
        "events_type_idx"
      );
    })
  );
});
