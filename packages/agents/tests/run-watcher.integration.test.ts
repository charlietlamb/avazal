import { expect } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { makeRunWatcher } from "../src/services/run-watcher";
import {
  AgentsTestLive,
  connectFake,
  expireLease,
  refreshedRuns,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

const watchedRow = (runId: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.row(runId), Option.getOrThrow)
  );

const watchUntil = (
  runId: string,
  done: (lastSeq: number, watch: boolean) => boolean
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const watcher = yield* makeRunWatcher;
      yield* watcher.tick;
      return yield* eventually(watchedRow(runId), (row) =>
        done(row.lastSeq, row.watch)
      );
    })
  );

const createUnstarted = (member: Member) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const { id: connectionId } = yield* connectFake(member);
    const created = yield* store.create({
      id: yield* makeBrandedId(AgentRunId, "arun"),
      organizationId: member.organizationId,
      requesterUserId: member.userId,
      connectionId,
      access: "key",
      harness: "fake",
      title: "Slow start",
      target: null,
      state: "queued",
      externalId: null,
      externalUrl: null,
      source: { _tag: "Direct" },
      bound: false,
      cursor: null,
    });
    return Option.getOrThrow(created);
  });

it.live(AgentsTestLive)("run watcher", (it) => {
  it.effect("leaves a run alone while its start is in flight", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { alice } = yield* tenancy("watch-starting");
        const run = yield* createUnstarted(alice);
        const watcher = yield* makeRunWatcher;

        yield* watcher.tick;
        const pending = yield* watchedRow(run.id);
        expect(pending.state).toBe("queued");
        expect(pending.leaseOwner).toBe("starting");

        yield* expireLease(run.id);
        yield* watcher.tick;
        const orphaned = yield* eventually(
          watchedRow(run.id),
          (row) => !row.watch
        );
        expect(orphaned.state).toBe("failed");
      })
    )
  );

  it.effect(
    "resumes after an interrupted watcher with no gaps or duplicates",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("watch-resume");
        const store = yield* RunStore;
        const run = yield* startedRun(alice);

        const partial = yield* watchUntil(run.id, (lastSeq) => lastSeq >= 6);
        expect(partial.watch).toBe(true);
        expect(partial.state).toBe("working");
        expect(partial.leaseOwner).not.toBeNull();

        yield* expireLease(run.id);
        const finished = yield* watchUntil(run.id, (_, watch) => !watch);
        expect(finished.state).toBe("review");
        expect(finished.lastSeq).toBeGreaterThan(partial.lastSeq);

        const events = yield* store.events(alice.organizationId, run.id, 0);
        expect(events.map(({ seq }) => seq)).toEqual(
          events.map((_, index) => index + 1)
        );
        const tags = events.map(({ event }) => event._tag);
        expect(tags.filter((tag) => tag === "UserMessage")).toHaveLength(1);
        expect(tags.filter((tag) => tag === "TextDone")).toHaveLength(1);
        expect(tags.filter((tag) => tag === "StepStarted")).toHaveLength(1);
        const streamed = events.flatMap(({ event }) =>
          event._tag === "TextDelta" ? [event.delta] : []
        );
        const done = events.find(({ event }) => event._tag === "TextDone");
        expect(done?.event._tag === "TextDone" && done.event.text).toBe(
          streamed.join("")
        );
        expect(events.at(-1)?.event).toEqual({
          _tag: "StateChanged",
          state: "review",
        });
        expect(
          refreshedRuns.filter((id) => id === run.id).length
        ).toBeGreaterThanOrEqual(2);
      })
  );
});
