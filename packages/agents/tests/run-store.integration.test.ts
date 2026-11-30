import { expect } from "bun:test";
import type { RunEvent, RunState } from "@avazal/schema/agents/runs/events";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { RunControl } from "../src/services/run-control";
import {
  AgentsTestLive,
  connectFake,
  startedRun,
  startRun,
  tenancy,
} from "./support/agents-test-live";

const state = (next: RunState) =>
  ({ _tag: "StateChanged", state: next }) as const;

const delta = (text: string): RunEvent => ({
  _tag: "TextDelta",
  partId: "p",
  delta: text,
});

it.live(AgentsTestLive)("run store", (it) => {
  it.effect("dedupes by key and counts sequence numbers", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-dedupe");
      const store = yield* RunStore;
      const run = yield* startedRun(alice);
      const row = { id: run.id, organizationId: alice.organizationId };
      const batch = [
        { event: delta("a"), key: "k1" },
        { event: delta("b"), key: "k2" },
        { event: delta("b again"), key: "k2" },
        { event: delta("anonymous"), key: null },
        { event: delta("anonymous"), key: null },
      ];
      const first = yield* store.append(row, batch);
      expect(first.map(({ seq }) => seq)).toEqual([2, 3, 4, 5]);
      expect(yield* store.append(row, batch.slice(0, 3))).toEqual([]);
      const found = yield* store.row(run.id);
      expect(Option.getOrThrow(found).lastSeq).toBe(5);
      const stored = yield* store.events(alice.organizationId, run.id, 0);
      expect(stored.map(({ seq }) => seq)).toEqual([1, 2, 3, 4, 5]);
    })
  );

  it.effect("follows state changes and never leaves a final state", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-state");
      const store = yield* RunStore;
      const run = yield* startedRun(alice);
      const row = { id: run.id, organizationId: alice.organizationId };
      const stateOf = Effect.map(
        store.row(run.id),
        (found) => Option.getOrThrow(found).state
      );
      expect(yield* stateOf).toBe("queued");
      yield* store.append(row, [{ event: state("working"), key: "s1" }]);
      expect(yield* stateOf).toBe("working");
      yield* store.append(row, [
        { event: state("done"), key: "s2" },
        { event: state("working"), key: "s3" },
      ]);
      expect(yield* stateOf).toBe("done");
      yield* store.append(row, [{ event: state("review"), key: "s4" }]);
      expect(yield* stateOf).toBe("done");
    })
  );

  it.effect("a poll that repeats the current state stores nothing", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-repeat");
      const store = yield* RunStore;
      const run = yield* startedRun(alice);
      const row = { id: run.id, organizationId: alice.organizationId };
      const poll = [{ event: state("working"), key: null }];
      expect(yield* store.append(row, poll)).toHaveLength(1);
      expect(yield* store.append(row, poll)).toEqual([]);
      yield* store.append(row, [{ event: state("needs_input"), key: null }]);
      expect(yield* store.append(row, poll)).toHaveLength(1);
    })
  );

  it.effect("hides runs from other members and other orgs", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("store-private");
      const store = yield* RunStore;
      const control = yield* RunControl;
      const run = yield* startedRun(alice);
      expect((yield* store.list(alice)).map(({ id }) => id)).toEqual([run.id]);
      for (const outsider of [bob, carol]) {
        expect(yield* store.list(outsider)).toEqual([]);
        expect(Option.isNone(yield* store.find(outsider, run.id))).toBe(true);
        const error = yield* Effect.flip(control.snapshot(outsider, run.id));
        expect(error._tag).toBe("RunNotFound");
      }
      expect(yield* store.events(carol.organizationId, run.id, 0)).toEqual([]);
      expect((yield* control.snapshot(alice, run.id)).events).toHaveLength(1);
    })
  );

  it.effect("reads a long event log in pages, in order and complete", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-pages");
      const store = yield* RunStore;
      const run = yield* startedRun(alice);
      const row = { id: run.id, organizationId: alice.organizationId };
      const before = (yield* store.events(alice.organizationId, run.id, 0))
        .length;
      const texts = Array.from({ length: 1234 }, (_, index) => `d${index}`);
      yield* store.append(
        row,
        texts.map((text) => ({ event: delta(text), key: null }))
      );
      const all = yield* store.events(alice.organizationId, run.id, 0);
      expect(all.map(({ seq }) => seq)).toEqual(
        Array.from({ length: before + texts.length }, (_, index) => index + 1)
      );
      expect(all.slice(before).map(({ event }) => event)).toEqual(
        texts.map(delta)
      );
      const tail = yield* store.events(alice.organizationId, run.id, 700);
      expect(tail).toEqual(all.slice(700));
    })
  );

  it.effect("finds the run started from a chat thread", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("store-thread");
      const store = yield* RunStore;
      const connection = yield* connectFake(alice);
      const conversationId = ConversationId.make("chcv_1");
      const source = (threadRootId: string): RunSource => ({
        _tag: "ChatThread",
        conversationId,
        threadRootId: ExternalId.make(threadRootId),
        label: "#general",
      });
      const create = (id: string, runSource: RunSource) =>
        store.create({
          id,
          organizationId: alice.organizationId,
          requesterUserId: alice.userId,
          connectionId: connection.id,
          access: "key",
          harness: "fake",
          title: `Run ${id}`,
          target: { id: "demo", label: "Demo repo" },
          state: "working",
          externalId: null,
          externalUrl: null,
          source: runSource,
          bound: false,
          cursor: null,
        });
      yield* create(`arun_${alice.organizationId}_a`, source("100.1"));
      yield* create(`arun_${alice.organizationId}_b`, source("200.1"));
      yield* create(`arun_${alice.organizationId}_c`, { _tag: "Direct" });
      const thread = {
        connectionId: connection.id,
        conversationId,
        organizationId: alice.organizationId,
        userId: alice.userId,
      };
      const found = yield* store.inThread({ ...thread, threadRootId: "200.1" });
      expect(found).toEqual(yield* store.row(`arun_${alice.organizationId}_b`));
      expect(
        yield* store.inThread({ ...thread, threadRootId: "300.1" })
      ).toEqual(Option.none());
    })
  );

  it.effect(
    "lets a teammate run on a shared key without seeing the owner's runs",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("store-shared");
        const store = yield* RunStore;
        const shared = yield* connectFake(alice, true);
        const aliceRun = yield* startRun(alice, shared.id);
        const bobRun = yield* startRun(bob, shared.id);
        expect((yield* store.list(bob)).map(({ id }) => id)).toEqual([
          bobRun.id,
        ]);
        expect((yield* store.list(alice)).map(({ id }) => id)).toEqual([
          aliceRun.id,
        ]);
      })
  );
});
