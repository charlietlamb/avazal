import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentConnection, trigger } from "@avazal/db/schema";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import {
  Clock,
  Effect,
  Either,
  Option,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { TriggerStore } from "../src/repositories/trigger-store";
import { TriggerDispatch } from "../src/services/dispatch/trigger-dispatch";
import { TriggerTry } from "../src/services/dispatch/trigger-try";
import { Triggers } from "../src/services/triggers";
import {
  DELIVERY_CHANNEL,
  DELIVERY_MESSAGE,
  PINNED_MODEL,
  SOURCE_MESSAGE,
  SUMMARY_TEXT,
} from "./support/native-slack-fake";
import { nativeStep } from "./support/native-slack-worker";
import {
  fixtureFor,
  NativeOffLive,
  NativeTestLive,
  progressOf,
  rawRuns,
  runRow,
} from "./support/native-slack-world";

it.live(NativeOffLive)("native Slack without an executor", (it) => {
  it.effect("rejects saving a native rule by default", () =>
    Effect.gen(function* () {
      const { save } = yield* fixtureFor("off");
      expect(
        Either.getLeft(yield* Effect.either(save)).pipe(Option.getOrThrow)._tag
      ).toBe("AgentUnavailable");
    }).pipe(Effect.provide(TestContext.TestContext))
  );
});

it.live(NativeTestLive)("native Slack dispatch", (it) => {
  it.effect(
    "saves an approved rule and dispatches one sealed run and DM per Slack event",
    () =>
      Effect.gen(function* () {
        const {
          owner,
          fake,
          draft,
          destination,
          conversationId,
          save,
          fire,
          post,
        } = yield* fixtureFor("dispatch");
        const target = yield* save;
        const rules = yield* Triggers;
        expect((yield* rules.get(owner, target.id)).agent).toEqual(draft.agent);
        const occurredAt = yield* post;
        fake.evidence.push({
          occurredAt,
          source: {
            conversationId: ConversationId.make("chcv_outside"),
            messageId: SOURCE_MESSAGE,
          },
          text: "Outside the approved channel.",
        });
        yield* fire(target);
        yield* fire(target);
        const rows = yield* rawRuns(target);
        expect(rows).toHaveLength(1);
        const raw = Option.getOrThrow(Option.fromNullable(rows[0]));
        expect(raw).toMatchObject({
          executor: "native",
          connectionId: null,
          requesterUserId: owner.userId,
          triggerCause: "message",
          state: "queued",
        });
        expect(raw.nativeInput).toBeInstanceOf(Uint8Array);
        expect(
          raw.nativeInput && Buffer.from(raw.nativeInput).includes(draft.prompt)
        ).toBe(false);
        const runId = Schema.decodeUnknownSync(AgentRunId)(raw.id);
        expect((yield* runRow(runId)).nativeInput).toMatchObject({
          ruleRevision: 1,
          templateVersion: 1,
          prompt: draft.prompt,
          requestedModel: PINNED_MODEL,
          destination,
          readScope: [conversationId],
          event: {
            _tag: "SlackMessage",
            conversationId,
            messageId: SOURCE_MESSAGE,
            threadRootId: SOURCE_MESSAGE,
            occurredAt,
          },
        });
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(fake.modelCalls).toEqual([[fake.evidence[0]]]);
        expect(fake.sends).toEqual([]);
        const ready = yield* runRow(runId);
        expect(ready.nativeResult).toEqual({
          _tag: "SlackResult",
          text: SUMMARY_TEXT,
          sources: [{ conversationId, messageId: SOURCE_MESSAGE }],
          resolvedModel: PINNED_MODEL,
        });
        const [sealed] = yield* rawRuns(target);
        expect(sealed?.nativeResult).toBeInstanceOf(Uint8Array);
        expect(
          sealed?.nativeResult &&
            Buffer.from(sealed.nativeResult).includes(SUMMARY_TEXT)
        ).toBe(false);
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("done");
        yield* fire(target);
        expect(yield* rawRuns(target)).toHaveLength(1);
        const settled = yield* runRow(runId);
        expect(settled).toMatchObject({ state: "done", model: PINNED_MODEL });
        expect(progressOf(settled.nativeProgress)).toMatchObject({
          attempts: 1,
          delivery: {
            _tag: "Delivered",
            receipt: {
              key: runId,
              channelId: DELIVERY_CHANNEL,
              messageId: DELIVERY_MESSAGE,
            },
          },
        });
        expect(fake.sends).toEqual([
          { key: runId, destination, text: SUMMARY_TEXT },
        ]);
        expect(
          (yield* rules.runs(owner)).find(({ id }) => id === runId)
        ).toMatchObject({ id: runId, cause: "message", state: "done" });
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  it.effect(
    "refuses jobs queued before an executor or native revision change",
    () =>
      Effect.gen(function* () {
        const { draft, owner, post, fake, conversationId } =
          yield* fixtureFor("fence");
        const db = yield* Database;
        const dispatch = yield* TriggerDispatch;
        const store = yield* TriggerStore;
        const connectionId = AgentConnectionId.make("acred_executor_fence");
        const at = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db.insert(agentConnection).values({
            id: connectionId,
            organizationId: owner.organizationId,
            ownerUserId: owner.userId,
            provider: "fake",
            accessKind: "key",
            label: "Fixture agent",
            principal: "fixture",
            hint: "",
            shared: false,
            status: "ok",
            secret: Buffer.from("fixture only"),
            targets: [],
            createdAt: at,
            updatedAt: at,
          })
        );
        const connected = {
          ...draft,
          agent: { _tag: "Connected", connectionId, targetId: null },
        } as const;
        const rule = yield* store.insert(owner, connected);
        yield* post;
        yield* store.update(owner.organizationId, rule.id, draft);
        const revision = Option.getOrThrow(yield* store.load(rule.id)).revision;
        const fired = {
          _tag: "Matched",
          conversationId,
          messageId: SOURCE_MESSAGE,
        } as const;

        yield* dispatch.fire(rule.id, fired);
        yield* Effect.promise(() =>
          db
            .update(trigger)
            .set({
              revision: sql`${trigger.revision} + 1`,
            })
            .where(eq(trigger.id, rule.id))
        );
        yield* dispatch.fire(rule.id, fired, revision);
        const edited = Option.getOrThrow(yield* store.load(rule.id)).revision;
        yield* store.update(owner.organizationId, rule.id, connected);
        expect(
          Option.getOrThrow(yield* store.load(rule.id)).trigger.agent?._tag
        ).toBe("Connected");
        yield* dispatch.fire(rule.id, fired, edited);
        expect(yield* rawRuns(rule)).toEqual([]);
        expect(fake.modelCalls).toEqual([]);
        expect(fake.sends).toEqual([]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  it.effect(
    "a scheduled window is admitted once and sent to its pinned recipient",
    () =>
      Effect.gen(function* () {
        const { fake, destination, conversationId, save, post } =
          yield* fixtureFor("schedule", "schedule");
        const target = yield* save;
        yield* post;
        yield* TestClock.adjust("1 second");
        const slot = new Date("2026-12-02T10:00:02Z");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(trigger)
            .set({ nextRunAt: slot })
            .where(eq(trigger.id, target.id))
        );
        const dispatch = yield* TriggerDispatch;
        const stored = yield* (yield* TriggerStore).load(target.id);
        const revision = Option.getOrUndefined(stored)?.revision;
        yield* dispatch.fire(target.id, { _tag: "Due", slot }, revision);
        yield* dispatch.fire(target.id, { _tag: "Due", slot }, revision);
        const rows = yield* rawRuns(target);
        expect(rows).toHaveLength(1);
        const runId = Schema.decodeUnknownSync(AgentRunId)(rows[0]?.id);
        expect((yield* runRow(runId)).nativeInput).toMatchObject({
          event: {
            _tag: "ScheduleWindow",
            ruleId: target.id,
            occurredAt: slot,
          },
          readScope: [conversationId],
          destination,
        });
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("done");
        expect(fake.modelCalls).toHaveLength(1);
        expect(fake.sends).toEqual([
          { key: runId, destination, text: SUMMARY_TEXT },
        ]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  it.effect(
    "run now uses the schedule's pinned sources and never sends a DM",
    () =>
      Effect.gen(function* () {
        const { owner, fake, conversationId, save, post } = yield* fixtureFor(
          "run-now",
          "schedule"
        );
        const target = yield* save;
        yield* post;
        yield* TestClock.adjust("1 second");
        const tries = yield* TriggerTry;
        const { runId } = yield* tries.runNow(owner, target.id);
        const queued = yield* runRow(runId);
        expect(queued.triggerCause).toBe("manual");
        expect(queued.nativeInput).toMatchObject({
          event: {
            _tag: "Preview",
            since: new Date("2026-12-02T09:00:00Z"),
            occurredAt: new Date("2026-12-02T10:00:02Z"),
          },
          readScope: [conversationId],
          requestedModel: PINNED_MODEL,
        });
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("done");
        const settled = yield* runRow(runId);
        expect(settled).toMatchObject({
          state: "done",
          nativeResult: { text: SUMMARY_TEXT },
        });
        expect(progressOf(settled.nativeProgress)).toMatchObject({
          attempts: 0,
          delivery: { _tag: "Skipped", reason: "preview" },
        });
        expect(fake.modelCalls).toHaveLength(1);
        expect(fake.sends).toEqual([]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );
});
