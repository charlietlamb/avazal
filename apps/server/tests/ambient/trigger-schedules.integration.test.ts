import { expect } from "bun:test";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { Database } from "@avazal/db/client";
import { agentRun, trigger } from "@avazal/db/schema";
import { TRIGGERS_PATH } from "@avazal/schema/ambient/triggers/api";
import { whenOf } from "@avazal/schema/ambient/triggers/trigger";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Duration, Effect, Option, Schedule } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { authSession, signUpAndOpen } from "../worker/worker-harness";

const schedule = {
  _tag: "Schedule",
  days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  at: "09:00",
  reads: [],
};

const draft = (routes: readonly unknown[]) => ({
  name: "Morning digest",
  scope: "personal",
  when: schedule,
  agent: { _tag: "Avazal" },
  prompt: "Summarise what I missed.",
  routes,
});

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    const member = yield* Option.match(opened, {
      onNone: () => Effect.dieMessage(`${email} has no organization`),
      onSome: Effect.succeed,
    });
    return { call: yield* apiClient(session), member };
  });

const nextRunOf = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ next: trigger.nextRunAt })
        .from(trigger)
        .where(eq(trigger.id, id))
    )
  ).pipe(Effect.map((rows) => rows[0]?.next?.toISOString()));

const runsOf = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(agentRun).where(eq(agentRun.triggerId, id))
    )
  );

const pauseOf = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ reason: trigger.pausedReason })
        .from(trigger)
        .where(eq(trigger.id, id))
    )
  ).pipe(Effect.map((rows) => rows[0]?.reason ?? null));

it.live(ApiHarness, 60_000)("trigger schedules", (it) => {
  it.effect(
    "a tick through the worker hands a due slot to dispatch once and moves the slot",
    () =>
      Effect.gen(function* () {
        const { member } = yield* signedUp("cy@trigger-schedules.test");
        const saved = yield* Effect.flatMap(TriggerStore, (store) =>
          store.insert(member, {
            name: "Morning digest",
            scope: "personal",
            when: whenOf({
              _tag: "Schedule",
              days: ["monday"],
              at: "09:00",
              reads: [],
            }),
            agent: { _tag: "Avazal" },
            prompt: "Summarise what I missed.",
            routes: [],
          })
        );
        const slot = new Date(
          Date.now() - Duration.toMillis(Duration.minutes(1))
        );
        yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .update(trigger)
              .set({ nextRunAt: slot })
              .where(eq(trigger.id, saved.id))
          )
        );
        const tick = Effect.flatMap(AmbientQueue, (queue) =>
          queue.enqueue([{ _tag: "TriggerTick" }])
        );
        yield* tick;
        const reason = yield* pauseOf(saved.id).pipe(
          Effect.filterOrFail((paused) => paused !== null),
          Effect.retry(
            Schedule.spaced(Duration.millis(250)).pipe(
              Schedule.upTo(Duration.seconds(20))
            )
          )
        );
        expect(reason).toBe("key_broken");
        expect(Date.parse((yield* nextRunOf(saved.id)) ?? "")).toBeGreaterThan(
          slot.getTime()
        );
        expect(yield* runsOf(saved.id)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SC-25: a schedule with a Thread route is a 400 through the API and nothing is stored",
    () =>
      Effect.gen(function* () {
        const { call } = yield* signedUp("ada@trigger-schedules.test");
        for (const mode of ["draft", "post"]) {
          const created = yield* call(TRIGGERS_PATH, {
            method: "POST",
            body: JSON.stringify(draft([{ _tag: "Thread", mode }])),
          });
          expect(created.status).toBe(400);
        }
        expect((yield* call(TRIGGERS_PATH)).body).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SC-18: remembering a new time zone moves a saved schedule's next slot",
    () =>
      Effect.gen(function* () {
        const { call, member } = yield* signedUp("bo@trigger-schedules.test");
        const remember = (timeZone: string) =>
          call("/v1/scheduling/time-zone", {
            method: "PUT",
            body: JSON.stringify({ timeZone }),
          });
        expect((yield* remember("UTC")).status).toBe(204);
        const saved = yield* Effect.flatMap(TriggerStore, (store) =>
          store.insert(member, {
            name: "Morning digest",
            scope: "personal",
            when: whenOf({
              _tag: "Schedule",
              days: ["monday"],
              at: "09:00",
              reads: [],
            }),
            agent: { _tag: "Avazal" },
            prompt: "Summarise what I missed.",
            routes: [],
          })
        );
        const before = yield* nextRunOf(saved.id);
        expect(before?.endsWith("T09:00:00.000Z")).toBe(true);
        expect((yield* remember("Asia/Tokyo")).status).toBe(204);
        expect((yield* nextRunOf(saved.id))?.endsWith("T00:00:00.000Z")).toBe(
          true
        );
      }).pipe(Effect.scoped)
  );
});
