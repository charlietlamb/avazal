import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Deferred, Effect, Fiber, Queue, Stream, TestClock } from "effect";
import { EventStore } from "../../src/store/event-store";
import { TAIL_CHANNEL } from "../../src/store/watermark";
import { assignActor } from "../support/graph";
import { live, note } from "../support/notes";
import { ListenerScript } from "../support/scripted-listener";
import {
  append,
  asViewer,
  createdIds,
  rows,
  scriptedStoreLayer,
  seedSource,
  setSourceEnabled,
  tailAfter,
} from "../support/test-store";

const idsOf = (page: { items: ReadonlyArray<{ id: string }> }) =>
  page.items.map((item) => item.id);

const ORG = "org_scripted";
const SOURCE = "src_scripted";

const write = (name: string) =>
  Effect.map(append(ORG, live(SOURCE, [note(name)])), createdIds);

it.layer(scriptedStoreLayer)("event store tail", (test) => {
  test.effect(
    "delivers writes around the LISTEN ack and first watermark, after a reconnect and on the drain",
    () =>
      Effect.gen(function* () {
        yield* seedSource(ORG, SOURCE);
        const script = yield* ListenerScript;
        const store = yield* EventStore;
        const got = yield* Queue.unbounded<string>();
        const takeAll = (count: number) =>
          Effect.map(Queue.takeBetween(got, count, count), (ids) => [...ids]);

        const before = yield* write("before");
        const tail = yield* Effect.fork(
          store.tail(0, "concise").pipe(
            Stream.runForEach((event) => Queue.offer(got, event.id)),
            asViewer(ORG)
          )
        );
        const options = yield* Deferred.await(script.listening);
        const between = yield* write("between");
        yield* Deferred.succeed(script.proceed, undefined);
        expect(yield* takeAll(2)).toEqual([...before, ...between]);

        const notified = yield* write("notified");
        options.onNotification(TAIL_CHANNEL, "org_elsewhere");
        options.onNotification(TAIL_CHANNEL, ORG);
        expect(yield* takeAll(1)).toEqual(notified);

        const missed = yield* write("missed");
        yield* options.onReconnect;
        expect(yield* takeAll(1)).toEqual(missed);

        const drained = yield* write("drained");
        yield* TestClock.adjust("30 seconds");
        expect(yield* takeAll(1)).toEqual(drained);

        yield* Fiber.interrupt(tail);
        expect(yield* Queue.size(got)).toBe(0);
      })
  );

  test.effect(
    "tailAfter reads only events after the seq, oldest first, and idles on its own seq",
    () =>
      Effect.gen(function* () {
        const org = "org_tail_after";
        yield* seedSource(org, "src_tail_after");
        const ids = createdIds(
          yield* append(
            org,
            live(
              "src_tail_after",
              [1, 2, 3].map((n) => note(n))
            )
          )
        );
        const all = yield* tailAfter(org, { afterSeq: 0 });
        expect(idsOf(all)).toEqual(ids);

        const [first, second] = all.items;
        const rest = yield* tailAfter(org, { afterSeq: first?.seq ?? 0 });
        expect(idsOf(rest)).toEqual(ids.slice(1));

        const one = yield* tailAfter(org, { afterSeq: 0, limit: 1 });
        expect(idsOf(one)).toEqual(ids.slice(0, 1));
        expect(one.nextSeq).toBe(first?.seq ?? -1);
        const next = yield* tailAfter(org, { afterSeq: one.nextSeq, limit: 1 });
        expect(idsOf(next)).toEqual(ids.slice(1, 2));
        expect(next.nextSeq).toBe(second?.seq ?? -1);

        const idle = yield* tailAfter(org, { afterSeq: all.nextSeq });
        expect(idle).toEqual({ items: [], nextSeq: all.nextSeq });
        const ahead = yield* tailAfter(org, { afterSeq: all.nextSeq + 100 });
        expect(ahead).toEqual({ items: [], nextSeq: all.nextSeq + 100 });

        const late = createdIds(
          yield* append(org, live("src_tail_after", [note(4)]))
        );
        const fresh = yield* tailAfter(org, { afterSeq: all.nextSeq });
        expect(idsOf(fresh)).toEqual(late);
      })
  );

  test.effect("tailAfter hides a disabled source and applies its filters", () =>
    Effect.gen(function* () {
      const org = "org_tail_filters";
      yield* seedSource(org, "src_tail_web");
      yield* seedSource(org, "src_tail_slack", "slack");
      yield* seedSource(org, "src_tail_off");
      yield* append(
        org,
        live("src_tail_web", [note("w", { actor: "slack:user:u1" })])
      );
      yield* append(
        org,
        live("src_tail_slack", [note("s", { actor: "slack:user:u2" })])
      );
      yield* append(org, live("src_tail_off", [note("o")]));
      yield* assignActor(org, "slack:user:u1", "per_tail");
      yield* setSourceEnabled(org, "src_tail_off", false);

      const subjects = (page: { items: ReadonlyArray<{ subject: string }> }) =>
        page.items.map((event) => event.subject);
      expect(subjects(yield* tailAfter(org, { afterSeq: 0 }))).toEqual([
        "note:w",
        "note:s",
      ]);
      expect(
        subjects(yield* tailAfter(org, { afterSeq: 0, person: ["per_tail"] }))
      ).toEqual(["note:w"]);
      expect(
        subjects(yield* tailAfter(org, { afterSeq: 0, sourceKind: ["slack"] }))
      ).toEqual(["note:s"]);

      const none = yield* tailAfter(org, {
        afterSeq: 0,
        person: ["per_nobody"],
      });
      const [watermark] = yield* rows<{ seq: number }>(
        sql`select seq::int as seq from ledger.watermarks where org_id = ${org}`
      );
      expect(none).toEqual({ items: [], nextSeq: watermark?.seq ?? -1 });
    })
  );
});
