import { expect } from "bun:test";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import { TRIGGERS_PATH } from "@avazal/schema/ambient/triggers/api";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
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

it.live(ApiHarness, 60_000)("trigger schedules", (it) => {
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
            when: {
              _tag: "Schedule",
              days: ["monday"],
              at: "09:00",
              reads: [],
            },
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
