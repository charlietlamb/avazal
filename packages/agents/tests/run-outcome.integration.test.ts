import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { type NewRun, RunStore } from "../src/repositories/run-store";
import { AgentsTestLive, tenancy } from "./support/agents-test-live";

const newRun = (owner: Member, id: string): NewRun => ({
  id,
  organizationId: owner.organizationId,
  requesterUserId: owner.userId,
  connectionId: null,
  access: "key",
  harness: "fake",
  title: "Check the readme",
  target: null,
  state: "working",
  externalId: null,
  externalUrl: null,
  source: { _tag: "Direct" },
  bound: false,
  cursor: null,
});

const seedTrigger = (owner: Member) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const id = `trg_${owner.organizationId}` as TriggerId;
    yield* Effect.promise(() =>
      db.insert(trigger).values({
        id,
        organizationId: owner.organizationId,
        ownerUserId: owner.userId,
        scope: "team",
        name: new Uint8Array(1),
        when: new Uint8Array(1),
        prompt: new Uint8Array(1),
        enabled: true,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    );
    return id;
  });

const finish = (owner: Member, id: string, events: readonly RunEvent[]) =>
  Effect.flatMap(RunStore, (store) =>
    store.append(
      { id, organizationId: owner.organizationId },
      events.map((event) => ({ event, key: null }))
    )
  );

const reportOf = (id: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.row(id), (row) => Option.getOrThrow(row).outcome)
  );

const PR = { label: "Fix login", url: "https://github.com/acme/web/pull/7" };

it.live(AgentsTestLive)("run outcomes", (it) => {
  it.effect(
    "a finished trigger run keeps its summary and output links, with the cause it started from",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("outcome-done");
        const store = yield* RunStore;
        const triggerId = yield* seedTrigger(alice);
        const id = "arun_outcome_done";
        yield* store.createWithin(newRun(alice, id), {
          cause: "schedule",
          limit: 5,
          since: new Date(0),
          triggerId,
        });
        expect(yield* reportOf(id)).toBeNull();
        yield* finish(alice, id, [
          {
            _tag: "Reported",
            summary: "Opened a draft pull request",
            status: "done",
            outcomes: [PR],
            source: "agent",
          },
          { _tag: "StateChanged", state: "done" },
        ]);
        expect(yield* reportOf(id)).toEqual({
          summary: "Opened a draft pull request",
          failure: null,
          outputs: [PR],
        });
        const [view] = yield* store.listForTriggers(alice.organizationId, [
          triggerId,
        ]);
        expect(view).toMatchObject({
          cause: "schedule",
          report: {
            summary: "Opened a draft pull request",
            failure: null,
            outputs: [PR],
            deliveries: [],
          },
        });
      })
  );

  it.effect("a failed trigger run keeps why it failed", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("outcome-failed");
      const store = yield* RunStore;
      const triggerId = yield* seedTrigger(alice);
      const id = "arun_outcome_failed";
      yield* store.createWithin(newRun(alice, id), {
        cause: "message",
        limit: 5,
        since: new Date(0),
        triggerId,
      });
      yield* finish(alice, id, [
        { _tag: "StepStarted", stepId: "s", kind: "tool", title: "Post" },
        {
          _tag: "StepFinished",
          stepId: "s",
          outcome: "failed",
          summary: "not_in_channel",
        },
        {
          _tag: "StateChanged",
          state: "failed",
          detail: "Couldn't post in #eng",
        },
      ]);
      expect(yield* reportOf(id)).toEqual({
        summary: null,
        failure: { reason: "Couldn't post in #eng", detail: "not_in_channel" },
        outputs: [],
      });
    })
  );

  it.effect("a run that isn't from a trigger records no outcome", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("outcome-plain");
      const store = yield* RunStore;
      const id = "arun_outcome_plain";
      yield* store.create(newRun(alice, id));
      yield* finish(alice, id, [
        {
          _tag: "Reported",
          summary: "All done",
          status: "done",
          outcomes: [],
          source: "agent",
        },
        { _tag: "StateChanged", state: "done" },
      ]);
      expect(yield* reportOf(id)).toBeNull();
      const [view] = yield* store.list(alice);
      expect(view?.report).toBeUndefined();
      expect(view?.cause).toBeUndefined();
    })
  );

  it.effect("deliveries pile up in the order they were recorded", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("outcome-deliveries");
      const store = yield* RunStore;
      const triggerId = yield* seedTrigger(alice);
      const id = "arun_outcome_deliveries" as AgentRunId;
      yield* store.createWithin(newRun(alice, id), {
        cause: "manual",
        limit: 5,
        since: new Date(0),
        triggerId,
      });
      const placed = { route: "Channel", ok: true, reason: null } as const;
      const refused = {
        route: "List",
        ok: false,
        reason: "The owner isn't in that channel.",
      } as const;
      yield* store.recordDeliveries(id, [{ ...placed, at: new Date(1) }]);
      yield* store.recordDeliveries(id, []);
      yield* store.recordDeliveries(id, [{ ...refused, at: new Date(2) }]);
      const [view] = yield* store.listForTriggers(alice.organizationId, [
        triggerId,
      ]);
      expect(view?.report).toEqual({
        summary: null,
        failure: null,
        outputs: [],
        deliveries: [
          { ...placed, at: new Date(1) },
          { ...refused, at: new Date(2) },
        ],
      });
    })
  );
});
