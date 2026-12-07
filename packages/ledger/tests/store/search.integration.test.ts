import { expect } from "bun:test";
import { parseSearchQuery } from "@avazal/search/search/query";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { SearchQuery } from "../../src/schema/events-search";
import { searchMatch } from "../../src/store/search-keys";
import { exactTailQuery } from "../../src/store/search-repository";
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
  timeline,
} from "../support/test-store";

const ACTOR = "slack:user:micro";
const ORG = "org_search";
const SOURCE = "src_search";
const FRESH = 2000;
const HEAD_MATCHES = 5;
const OLD_MATCHES = 1500;

const ids = (page: { items: ReadonlyArray<{ id: string }> }) =>
  page.items.map((item) => item.id);

interface Page {
  readonly ids: readonly string[];
  readonly nextCursor: string | null;
}

const allPages = <E, R>(
  most: number,
  read: (cursor: { cursor?: string }) => Effect.Effect<Page, E, R>
) =>
  Effect.iterate(
    {
      ids: [] as readonly string[],
      cursor: {} as { cursor?: string },
      done: false,
    },
    {
      while: (state) => !state.done && state.ids.length <= most,
      body: (state) =>
        Effect.map(read(state.cursor), (page) => ({
          ids: [...state.ids, ...page.ids],
          cursor: page.nextCursor === null ? {} : { cursor: page.nextCursor },
          done: page.nextCursor === null,
        })),
    }
  ).pipe(Effect.map((state) => state.ids));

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
            rel: "implements",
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

  test.effect("the recheck compares whole words past 32 code points", () =>
    Effect.gen(function* () {
      const stem = "ж".repeat(32);
      yield* seedSource(ORG, SOURCE);
      const [long] = createdIds(
        yield* append(
          ORG,
          live(SOURCE, [note("long", { title: `${stem}alpha` })])
        )
      );
      expect(ids(yield* search(ORG, { query: `${stem}beta` }))).toEqual([]);
      expect(ids(yield* search(ORG, { query: `${stem}alpha` }))).toEqual([
        long ?? "",
      ]);
    })
  );

  test.effect(
    "search and timeline page losslessly across sub-millisecond and millisecond timestamps",
    () =>
      Effect.gen(function* () {
        const org = "org_micros";
        yield* seedSource(org, SOURCE);
        yield* append(
          org,
          live(
            SOURCE,
            [1, 2, 3, 4, 5].map((n) =>
              note(`m${n}`, { actor: ACTOR, title: `micro ${n}` })
            )
          )
        );
        yield* execute(sql`
          update ledger.events set occurred_at = timestamptz '2026-01-01 00:00:00+00'
            + (case subject when 'note:m4' then 2000 when 'note:m5' then 3000
               else right(subject, 1)::int * 100 end) * interval '1 microsecond'
          where org_id = ${org}`);
        const newest = yield* rows<{ id: string; subject: string }>(sql`
          select id, subject from ledger.events where org_id = ${org}
          order by occurred_at desc, id desc`);

        const expected = newest.map((row) => row.id);
        const found = yield* allPages(expected.length, (cursor) =>
          Effect.map(
            search(org, { query: "micro", limit: 1, ...cursor }),
            (page) => ({ ids: ids(page), nextCursor: page.nextCursor })
          )
        );
        expect(found).toEqual(expected);
        const grouped = yield* allPages(expected.length, (cursor) =>
          Effect.map(
            timeline(org, { actor: ACTOR, limit: 1, ...cursor }),
            (page) => ({
              ids: page.items.map((group): string => group.latest.id),
              nextCursor: page.nextCursor,
            })
          )
        );
        expect(grouped.toSorted()).toEqual(expected.toSorted());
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

        const floor = { from: minutesAgo(FRESH + 10 + 700.5) };
        const bounded = yield* allPages(exact.length, (resume) =>
          Effect.map(
            search(ORG, { query: "common", limit: 20, ...floor, ...resume }),
            (page) => ({ ids: ids(page), nextCursor: page.nextCursor })
          )
        );
        expect(bounded).toEqual(exact.slice(0, HEAD_MATCHES + 701));
      })
  );

  test.effect(
    "a browse behind a burst of newer work lifecycle events still fills its page",
    () =>
      Effect.gen(function* () {
        const org = "org_lifecycle_burst";
        yield* seedSource(org, SOURCE);
        const older = yield* seedNotes(
          org,
          SOURCE,
          Array.from({ length: 30 }, (_, n) =>
            note(`older-${n}`, { occurredAt: minutesAgo(FRESH + 10 + n) })
          )
        );
        yield* seedNotes(
          org,
          SOURCE,
          Array.from({ length: FRESH }, (_, n) =>
            note(`burst-${n}`, { occurredAt: minutesAgo(n) })
          )
        );
        yield* execute(
          sql`update ledger.events set type = 'avazal.work.opened' where org_id = ${org} and subject like 'note:burst-%'`
        );
        const page = yield* search(org, { limit: 20 });
        expect(page.older).toBeUndefined();
        expect(ids(page)).toEqual(older.slice(0, 20));
      })
  );

  test.effect("the type-prefix search tail plans on the type index", () =>
    Effect.gen(function* () {
      yield* execute(sql`analyze`);
      const query = yield* Schema.decodeUnknown(SearchQuery)({
        query: "common",
        typePrefix: "pr.",
      });
      const terms = parseSearchQuery(query.query ?? "");
      const plan = yield* rows<{ "QUERY PLAN": string }>(
        sql`explain ${exactTailQuery(
          {
            orgId: ORG,
            viewer: null,
            asOfSeq: Number.MAX_SAFE_INTEGER,
            matches: yield* searchMatch(ORG, terms),
            query,
            terms,
          },
          { micros: Date.now() * 1000, id: "" },
          undefined,
          query.limit + 1
        )}`
      );
      expect(plan.map((row) => row["QUERY PLAN"]).join("\n")).toContain(
        "events_type_idx"
      );
    })
  );
});
