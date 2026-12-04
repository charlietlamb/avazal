import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Database } from "@avazal/db/client";
import { ambientReceipt } from "@avazal/db/schema";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ReceiptId } from "@avazal/schema/ambient/effects";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Effect, Exit, Layer, Option, Schema } from "effect";
import { AmbientEffects } from "../../src/services/ambient-effects";
import { LabelArrivalsLive } from "../../src/services/assistant/label-arrivals";
import { NoticeDelivery } from "../../src/services/notices/deliver-notice";
import { AmbientNotices } from "../../src/services/notices/notices";
import { arrivalWorld, groupOf } from "../assistant/arrival-world";
import { owedTestLayer } from "../assistant/owed-test-layer";
import {
  EffectsTestLive,
  queue,
  resetFakes,
  slack,
  step,
  team,
  x,
} from "../support/effects-harness";

const AGED_MINUTES = 5;

const decodeReceiptId = Schema.decodeUnknownSync(ReceiptId);

const aged = (id: ReceiptId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(ambientReceipt)
        .set({ createdAt: new Date(Date.now() - AGED_MINUTES * 60_000) })
        .where(eq(ambientReceipt.id, id))
    )
  );

const receiptAt = (organizationId: string, stepKey: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: ambientReceipt.id })
        .from(ambientReceipt)
        .where(
          and(
            eq(ambientReceipt.organizationId, organizationId),
            eq(ambientReceipt.stepKey, stepKey)
          )
        )
    )
  ).pipe(Effect.map((rows) => rows.map(({ id }) => decodeReceiptId(id))));

const queuedFor = (id: ReceiptId) =>
  queue.enqueued.filter(
    ({ job }) => job._tag === "DeliverNotice" && job.receiptId === id
  );

const sweepFor = (id: ReceiptId) =>
  Effect.gen(function* () {
    queue.enqueued.length = 0;
    yield* Effect.flatMap(AmbientNotices, (notices) => notices.resend);
    return queuedFor(id);
  });

const deliverAll = Effect.gen(function* () {
  const delivery = yield* NoticeDelivery;
  yield* Effect.forEach(
    queue.enqueued.splice(0),
    ({ job }) =>
      job._tag === "DeliverNotice" ? delivery.deliver(job) : Effect.void,
    { discard: true }
  );
});

const stateChanged = (state: "failed"): RunEvent => ({
  _tag: "StateChanged",
  state,
});

const runFor = (member: Member) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const created = yield* store.create({
      id: yield* makeBrandedId(AgentRunId, "arun"),
      organizationId: member.organizationId,
      requesterUserId: member.userId,
      connectionId: null,
      access: "key",
      harness: "fake" as const,
      title: "Fix invite links",
      target: null,
      state: "working" as const,
      externalId: null,
      externalUrl: null,
      source: { _tag: "Direct" as const },
      bound: false,
      cursor: null,
    });
    return Option.getOrThrow(created);
  });

it.live(EffectsTestLive, 90_000)("queue failures keep the work", (it) => {
  it.effect(
    "QF-01: a needs-you notice whose enqueue fails surfaces the failure to its caller, keeps its receipt, and the sweep delivers it once",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const crew = yield* team("qf-needs-you", "slack");
        const effects = yield* AmbientEffects;
        const send = effects.notify(
          crew.owner,
          {
            ...crew.message,
            who: crew.maya.memberId,
            template: "needs_you" as const,
          },
          step("qf-01:n1")
        );
        queue.crashNext = true;
        const exit = yield* Effect.exit(send);
        expect(Exit.isFailure(exit)).toBe(true);
        expect(queue.enqueued).toEqual([]);

        const stored = yield* receiptAt(crew.owner.organizationId, "qf-01:n1");
        expect(stored).toHaveLength(1);
        const id = Arr.unsafeGet(stored, 0);
        expect(yield* sweepFor(id)).toEqual([]);
        yield* aged(id);
        const resent = yield* sweepFor(id);
        expect(resent).toHaveLength(1);
        yield* deliverAll;
        expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
          x("U0MAYA"),
        ]);
        expect(yield* sweepFor(id)).toEqual([]);

        const retried = yield* send;
        expect(retried.id).toBe(id);
      })
  );

  it.effect(
    "QF-02: a run notice whose enqueue fails keeps its receipt and the sweep delivers it once",
    () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const crew = yield* team("qf-run-notice", "slack");
        const run = yield* runFor(crew.maya);
        const store = yield* RunStore;
        queue.crashNext = true;
        yield* Effect.exit(
          store.append(run, [{ event: stateChanged("failed"), key: null }])
        );

        const db = yield* Database;
        const stored = yield* Effect.promise(() =>
          db
            .select({ id: ambientReceipt.id })
            .from(ambientReceipt)
            .where(eq(ambientReceipt.runId, run.id))
        );
        expect(stored).toHaveLength(1);
        const id = decodeReceiptId(Arr.unsafeGet(stored, 0).id);
        expect(queuedFor(id)).toEqual([]);
        yield* aged(id);
        expect(yield* sweepFor(id)).toHaveLength(1);
        yield* deliverAll;
        expect(slack.posted.map(({ to }) => to.userExternalId)).toEqual([
          x("U0MAYA"),
        ]);
        expect(yield* sweepFor(id)).toEqual([]);
      })
  );
});

it.live(LabelArrivalsLive.pipe(Layer.provideMerge(owedTestLayer(50))), 120_000)(
  "queue failures in label arrivals",
  (it) => {
    it.effect(
      "QF-03: a Home refresh whose enqueue fails is not silently lost for that member or for the members after them",
      () =>
        Effect.gen(function* () {
          yield* resetFakes;
          const w = yield* arrivalWorld("qf-home", 121);
          const everyone = Arr.range(0, 120).map(w.external);
          yield* w.open("C0QFHOME", "channel", everyone);
          yield* w.group("G0QFHOME", everyone.slice(1));
          yield* w.openHomeForEveryone;
          const said = yield* w.ask(
            "C0QFHOME",
            w.external(0),
            "can you all look?",
            {
              mentions: [groupOf("G0QFHOME")],
            }
          );
          queue.crashNext = true;
          const exit = yield* Effect.exit(w.arrive(said));
          const refreshed = new Set(w.refreshed());
          expect(Exit.isFailure(exit) || refreshed.size === 120).toBe(true);
        })
    );
  }
);
