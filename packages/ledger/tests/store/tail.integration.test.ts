import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Deferred, Effect, Fiber, Queue, Stream, TestClock } from "effect";
import { EventStore } from "../../src/store/event-store";
import { TAIL_CHANNEL } from "../../src/store/watermark";
import { live, note } from "../support/notes";
import { ListenerScript } from "../support/scripted-listener";
import {
  append,
  asViewer,
  createdIds,
  scriptedStoreLayer,
  seedSource,
} from "../support/test-store";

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
});
