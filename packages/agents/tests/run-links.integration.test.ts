import { expect } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect, Option } from "effect";
import { HIDDEN } from "../src/harness/fake/fake";
import { RunStore } from "../src/repositories/run-store";
import { RunControl } from "../src/services/run-control";
import { RunLinks, type SlackLink } from "../src/services/run-links";
import { makeRunWatcher } from "../src/services/run-watcher";
import {
  AgentsTestLive,
  connectFake,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

const link = (sessionId: string): SlackLink => ({
  by: "Alice",
  harness: "fake",
  prompt: "Fix the flaky login test",
  sessionId,
  source: {
    _tag: "ChatThread",
    conversationId: ConversationId.make("chcv_links"),
    threadRootId: ExternalId.make("1794581316.041549"),
    messageId: ExternalId.make("1794581316.041549"),
    label: "# parity · Alice's thread",
  },
});

const adopt = (member: Member, sessionId: string) =>
  Effect.flatMap(RunLinks, (links) => links.adopt(member, link(sessionId)));

const runsOf = (member: Member) =>
  Effect.flatMap(RunStore, (store) => store.list(member));

it.live(AgentsTestLive)("run links", (it) => {
  it.effect("links a session the requester's key can see and streams it", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { alice } = yield* tenancy("links-visible");
        yield* connectFake(alice);
        const run = Option.getOrThrow(yield* adopt(alice, "s-visible"));
        expect(run.source).toMatchObject({
          _tag: "ChatThread",
          messageId: "1794581316.041549",
        });
        expect(run.bound).toBe(false);
        expect(run.externalUrl).toBe(
          "https://agents.avazal.test/runs/s-visible"
        );

        const watcher = yield* makeRunWatcher;
        yield* watcher.tick;
        const control = yield* RunControl;
        const settled = yield* eventually(
          control.snapshot(alice, run.id),
          ({ run: current }) => current.state === "review"
        );
        const tags = settled.events.map(({ event }) => event._tag);
        expect(tags[0]).toBe("UserMessage");
        expect(settled.events[0]?.event).toMatchObject({
          via: "slack",
          text: "Fix the flaky login test",
        });
        expect(tags).toContain("TextDone");
      })
    )
  );

  it.effect("links nothing when no key can see the session", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("links-hidden");
      yield* connectFake(alice);
      expect(Option.isNone(yield* adopt(alice, `${HIDDEN}-1`))).toBe(true);
      expect(yield* runsOf(alice)).toHaveLength(0);
    })
  );

  it.effect("links nothing without a key for that agent", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("links-keyless");
      expect(Option.isNone(yield* adopt(alice, "s-keyless"))).toBe(true);
      expect(yield* runsOf(alice)).toHaveLength(0);
    })
  );

  it.effect("repeat and concurrent deliveries make one run", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("links-once");
      yield* connectFake(alice);
      const results = yield* Effect.all(
        Array.from({ length: 6 }, () => adopt(alice, "s-once")),
        { concurrency: "unbounded" }
      );
      expect(results.filter(Option.isSome)).toHaveLength(1);
      expect(Option.isNone(yield* adopt(alice, "s-once"))).toBe(true);
      expect(yield* runsOf(alice)).toHaveLength(1);
    })
  );

  it.effect("a teammate's private key is never used", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("links-private");
      yield* connectFake(alice);
      expect(Option.isNone(yield* adopt(bob, "s-private"))).toBe(true);
      expect(yield* runsOf(bob)).toHaveLength(0);
    })
  );

  it.effect("a shared key links the run to the person who asked", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("links-shared");
      yield* connectFake(alice, true);
      const run = Option.getOrThrow(yield* adopt(bob, "s-shared"));
      expect(run.requesterId).toBe(bob.userId);
      expect(yield* runsOf(alice)).toHaveLength(0);
    })
  );

  it.effect("another organization's key never matches", () =>
    Effect.gen(function* () {
      const { alice, carol } = yield* tenancy("links-tenant");
      yield* connectFake(carol, true);
      expect(Option.isNone(yield* adopt(alice, "s-tenant"))).toBe(true);
    })
  );

  it.effect("a session Avazal already started is not linked again", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("links-started");
      const started = yield* startedRun(alice);
      const store = yield* RunStore;
      const row = Option.getOrThrow(yield* store.row(started.id));
      expect(Option.isNone(yield* adopt(alice, row.externalId ?? ""))).toBe(
        true
      );
      expect(yield* runsOf(alice)).toHaveLength(1);
    })
  );
});
