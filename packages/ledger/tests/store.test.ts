import { expect, test } from "bun:test";
import { Effect } from "effect";
import { EventStore, Viewer } from "../src/store";
import {
  createdEvent,
  eventInput,
  newTestOrg,
  runPostgres,
} from "./postgres-fixture";
import { trustedChain } from "./store-chain";
import { keysetPagination } from "./store-pagination";

const postgres = process.env.LEDGER_TEST_POSTGRES === "1" ? test : test.skip;
const source = "src_test";

postgres("appends, dedupes and rejects conflicts in input order", () =>
  runPostgres(
    Effect.gen(function* () {
      const store = yield* EventStore;
      const first = eventInput("first", { data: { a: 1, b: 2 } });
      const second = eventInput("second");
      const conflict = { ...first, title: "conflicting change" };
      const { items } = yield* store.write({
        sourceId: source,
        events: [first, conflict, second, { ...first, data: { b: 2, a: 1 } }],
      });
      expect(items.map(({ status }) => status)).toEqual([
        "created",
        "rejected",
        "created",
        "duplicate",
      ]);
      const firstEvent = createdEvent(items[0]);
      const secondEvent = createdEvent(items[2]);
      expect(items[1]).toEqual({
        status: "rejected",
        reason: "Idempotency key conflicts with an existing event",
      });
      expect(items[3]).toEqual({ status: "duplicate", event: firstEvent });
      expect(firstEvent.seq).toBeLessThan(secondEvent.seq);

      const replay = yield* store.append(source, [second, conflict, first]);
      expect(replay.items).toEqual([
        { status: "duplicate", event: secondEvent },
        items[1],
        { status: "duplicate", event: firstEvent },
      ]);
      const stored = yield* store.search({ source, format: "detailed" });
      expect(stored.items.map(({ id }) => id).sort()).toEqual(
        [firstEvent.id, secondEvent.id].sort()
      );
    })
  )
);

postgres(
  "keeps dedupe, search and chain traversal in the viewer organization",
  () =>
    runPostgres(
      Effect.gen(function* () {
        const store = yield* EventStore;
        const otherOrg = { orgId: newTestOrg() };
        const input = eventInput("shared", { title: "widget incident" });
        const remote = yield* store
          .append(source, [input])
          .pipe(Effect.provideService(Viewer, otherOrg));
        const foreignEvent = createdEvent(remote.items[0]);
        const local = yield* store.append(source, [
          { ...input, refs: [{ to: foreignEvent.id, rel: "mentions" }] },
        ]);
        const localEvent = createdEvent(local.items[0]);
        expect(localEvent.id).not.toBe(foreignEvent.id);

        const query = {
          query: "widget incident",
          subject: input.subject,
          source,
        };
        const localHits = yield* store.search(query);
        const foreignHits = yield* store
          .search(query)
          .pipe(Effect.provideService(Viewer, otherOrg));
        expect(localHits.items.map(({ id }) => id)).toEqual([localEvent.id]);
        expect(foreignHits.items.map(({ id }) => id)).toEqual([
          foreignEvent.id,
        ]);

        const chain = yield* store.chain({ ref: input.subject });
        expect(chain.items.map(({ id }) => id)).toEqual([localEvent.id]);
        expect(chain.refs).toEqual([]);
        const hidden = yield* Effect.flip(
          store.chain({ ref: foreignEvent.id })
        );
        expect(hidden._tag).toBe("NotFound");
      })
    )
);

postgres("pins search and timeline keysets when backdated events arrive", () =>
  runPostgres(keysetPagination)
);

postgres("keeps combining marks within exact search words", () =>
  runPostgres(
    Effect.gen(function* () {
      const store = yield* EventStore;
      yield* store.append(source, [
        eventInput("book", { title: "किताब" }),
        eventInput("letters", { title: "क त ब" }),
      ]);
      const hits = yield* store.search({ source, query: "किताब" });
      expect(hits.items.map(({ title }) => title)).toEqual(["किताब"]);
    })
  )
);

postgres(
  "matches only trusted deploy provenance and respects paused sources",
  () => runPostgres(trustedChain)
);
