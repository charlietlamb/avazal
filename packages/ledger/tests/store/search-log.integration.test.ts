import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { assignActor } from "../support/graph";
import { live, note } from "../support/notes";
import {
  append,
  createdIds,
  rows,
  search,
  seedSource,
  storeLayer,
  trySearch,
} from "../support/test-store";

const idsOf = (page: { items: ReadonlyArray<{ id: string }> }) =>
  page.items.map((item) => item.id);

const day = (n: number) => `2026-01-0${n}T12:00:00.000Z`;

const titles = (page: { items: ReadonlyArray<{ title: string }> }) =>
  page.items.map((item) => item.title);

const seedLog = (org: string, source: string, kind = "generic") =>
  Effect.gen(function* () {
    yield* seedSource(org, source, kind);
    return createdIds(
      yield* append(
        org,
        live(
          source,
          [1, 2, 3, 4, 5].map((n) =>
            note(n, {
              actor: `slack:user:u${n}`,
              title: `log ${n}`,
              occurredAt: day(6 - n),
            })
          )
        )
      )
    );
  });

const walk = (org: string, query: Parameters<typeof search>[1]) =>
  Effect.gen(function* () {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = yield* search(org, {
        ...query,
        limit: 2,
        ...(cursor === undefined ? {} : { cursor }),
      });
      seen.push(...idsOf(page));
      cursor = page.nextCursor ?? undefined;
    } while (cursor !== undefined);
    return seen;
  });

it.live(storeLayer())("event store log read", (test) => {
  test.effect(
    "an absent query reads the log newest first at the pinned seq; a blank one matches nothing",
    () =>
      Effect.gen(function* () {
        const ids = yield* seedLog("org_log_blank", "src_log_blank");
        const all = yield* search("org_log_blank", {});
        expect(idsOf(all)).toEqual(ids);
        expect(titles(all)).toEqual([
          "log 1",
          "log 2",
          "log 3",
          "log 4",
          "log 5",
        ]);
        const blank = yield* search("org_log_blank", { query: "?!" });
        expect(idsOf(blank)).toEqual([]);
        const [watermark] = yield* rows<{ seq: number }>(
          sql`select seq::int as seq from ledger.watermarks where org_id = 'org_log_blank'`
        );
        expect(all.asOfSeq).toBe(watermark?.seq ?? -1);
      })
  );

  test.effect(
    "from is inclusive, to is exclusive, and a query still applies",
    () =>
      Effect.gen(function* () {
        yield* seedLog("org_log_range", "src_log_range");
        const range = yield* search("org_log_range", {
          from: day(2),
          to: day(4),
        });
        expect(titles(range)).toEqual(["log 3", "log 4"]);
        const only = yield* search("org_log_range", {
          query: "log",
          from: day(2),
          to: day(4),
          limit: 1,
        });
        expect(titles(only)).toEqual(["log 3"]);
        expect(only.nextCursor).not.toBeNull();
        expect(
          yield* walk("org_log_range", { from: day(2), to: day(4) })
        ).toHaveLength(2);
      })
  );

  test.effect(
    "person filters through the identity applied at the pinned seq",
    () =>
      Effect.gen(function* () {
        yield* seedLog("org_log_person", "src_log_person");
        yield* assignActor("org_log_person", "slack:user:u1", "per_one");
        yield* assignActor("org_log_person", "slack:user:u2", "per_one");
        yield* assignActor("org_log_person", "slack:user:u3", "per_two");
        const one = yield* search("org_log_person", { person: ["per_one"] });
        expect(titles(one)).toEqual(["log 1", "log 2"]);
        const both = yield* search("org_log_person", {
          person: ["per_one", "per_two"],
        });
        expect(titles(both)).toEqual(["log 1", "log 2", "log 3"]);
        expect(
          titles(yield* search("org_log_person", { person: ["per_nobody"] }))
        ).toEqual([]);
      })
  );

  test.effect("sourceKind filters by the kind of the writing source", () =>
    Effect.gen(function* () {
      const org = "org_log_kind";
      yield* seedSource(org, "src_log_web");
      yield* seedSource(org, "src_log_slack", "slack");
      yield* append(
        org,
        live("src_log_web", [note("w", { title: "web one" })])
      );
      yield* append(
        org,
        live("src_log_slack", [note("s", { title: "slack one" })])
      );
      expect(titles(yield* search(org, { sourceKind: ["webhook"] }))).toEqual([
        "web one",
      ]);
      expect(titles(yield* search(org, { sourceKind: ["slack"] }))).toEqual([
        "slack one",
      ]);
      expect(
        titles(yield* search(org, { sourceKind: ["webhook", "slack"] }))
      ).toHaveLength(2);
      expect(titles(yield* search(org, { sourceKind: ["github"] }))).toEqual(
        []
      );
    })
  );

  test.effect("pages losslessly with a cursor under filters", () =>
    Effect.gen(function* () {
      const ids = yield* seedLog("org_log_pages", "src_log_pages");
      expect(yield* walk("org_log_pages", {})).toEqual(ids);
      expect(
        yield* walk("org_log_pages", { from: day(1), to: day(5) })
      ).toEqual(ids.slice(1));
    })
  );

  test.effect(
    "preview keeps the first lines and flat data, detailed keeps everything",
    () =>
      Effect.gen(function* () {
        const org = "org_log_preview";
        const text = `${"a".repeat(279)}😀 and the rest`;
        const data = {
          channel: "C1",
          count: 2,
          attachments: [{ text: "x" }],
          raw: { nested: true },
        };
        yield* seedSource(org, "src_log_preview");
        yield* append(org, live("src_log_preview", [note(1, { text, data })]));
        const [preview] = (yield* search(org, { format: "preview" })).items;
        const [detailed] = (yield* search(org, { format: "detailed" })).items;
        expect(preview?.text).toBe("a".repeat(279));
        expect(preview?.data).toEqual({
          channel: "C1",
          count: 2,
          attachments: [{ text: "x" }],
        });
        expect(detailed?.text).toBe(text);
        expect(detailed?.data).toEqual(data);
      })
  );

  test.effect("a cursor opens only for the filters it was issued under", () =>
    Effect.gen(function* () {
      const org = "org_log_cursor";
      yield* seedLog(org, "src_log_cursor");
      yield* assignActor(org, "slack:user:u1", "per_one");
      const page = yield* search(org, { limit: 1, from: day(1) });
      const cursor = page.nextCursor ?? "";
      expect(cursor).not.toBe("");
      for (const changed of [
        { from: day(2) },
        { from: day(1), to: day(5) },
        { from: day(1), person: ["per_one"] },
        { from: day(1), sourceKind: ["webhook" as const] },
        {},
      ]) {
        const rejected = yield* Effect.flip(
          trySearch(org, { limit: 1, cursor, ...changed })
        );
        expect(rejected._tag).toBe("CursorRejected");
      }
      const next = yield* search(org, { limit: 1, from: day(1), cursor });
      expect(next.items).toHaveLength(1);
    })
  );
});
