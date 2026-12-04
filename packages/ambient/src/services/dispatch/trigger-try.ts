import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunNotFound } from "@avazal/schema/agents/runs/errors";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  AgentUnavailable,
  TriggerNotFound,
} from "@avazal/schema/ambient/triggers/errors";
import type {
  AdmitRefusal,
  Fired,
} from "@avazal/schema/ambient/triggers/fired";
import { FiredAt } from "@avazal/schema/ambient/triggers/fired";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import { scheduleOf } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import type { TriggerRunStarted } from "@avazal/schema/public/triggers";
import { HttpApiError } from "@effect/platform";
import { Clock, Context, Effect, Either, Layer, Option, Schema } from "effect";
import { scheduleZone } from "../../domain/triggers/schedule";
import {
  type StoredTrigger,
  TriggerStore,
} from "../../repositories/trigger-store";
import { nativeStart } from "../native/native-start";
import { requireWrite, Triggers } from "../triggers";
import { tryDraft } from "./trigger-packet";
import { type LaunchError, TriggerRuns } from "./trigger-runs";
import { startOf } from "./trigger-starts";

type TryError = TriggerNotFound | AgentUnavailable | HttpApiError.Forbidden;

export interface TriggerTryShape {
  readonly retry: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<TriggerRunStarted, TryError | RunNotFound>;
  readonly runNow: (
    member: Member,
    id: TriggerId
  ) => Effect.Effect<TriggerRunStarted, TryError>;
}

export class TriggerTry extends Context.Tag("@avazal/ambient/TriggerTry")<
  TriggerTry,
  TriggerTryShape
>() {}

const unavailable = () =>
  new AgentUnavailable({
    message: "That agent isn't connected. Reconnect it and try again.",
  });

const refusedAs = (refusal: AdmitRefusal): TryError => {
  switch (refusal._tag) {
    case "Gone":
      return new TriggerNotFound({
        message: "No trigger with that id is yours.",
      });
    case "KeyBroken":
      return unavailable();
    default:
      return new HttpApiError.Forbidden();
  }
};

const launchFailedAs = (error: LaunchError): TryError =>
  error._tag === "ConnectionNotFound" || error._tag === "AgentRejected"
    ? unavailable()
    : new HttpApiError.Forbidden();

const decodeMatch = Schema.decodeUnknownOption(FiredAt);

const firedBy = ({ source, createdAt, match }: RunRow): Fired =>
  source._tag === "ChatThread"
    ? {
        _tag: "Matched",
        conversationId: source.conversationId,
        messageId: source.messageId ?? source.threadRootId,
        threadId: source.threadRootId,
        ...Option.match(decodeMatch(match), {
          onNone: () => ({}),
          onSome: (score) => ({ score }),
        }),
      }
    : { _tag: "Due", slot: createdAt };

export const TriggerTryLive = Layer.effect(
  TriggerTry,
  Effect.gen(function* () {
    const triggers = yield* Triggers;
    const store = yield* TriggerStore;
    const runStore = yield* RunStore;
    const runs = yield* TriggerRuns;

    const insideTriggerRun = (member: Member) => {
      const grant = member.agent?.run;
      return grant === undefined
        ? Effect.succeed(false)
        : Effect.map(runStore.row(grant.runId), (row) =>
            Option.exists(row, ({ triggerId }) => triggerId !== undefined)
          );
    };

    const outsideTriggerRuns = (member: Member) =>
      Effect.flatMap(insideTriggerRun(member), (inside) =>
        inside ? Effect.fail(new HttpApiError.Forbidden()) : Effect.void
      );

    const writable = Effect.fn("TriggerTry.writable")(function* (
      member: Member,
      id: TriggerId
    ) {
      const visible = yield* triggers.get(member, id);
      yield* requireWrite(member, visible.scope, visible.ownerId);
      const found = yield* store.load(id);
      if (Option.isNone(found)) {
        return yield* refusedAs({ _tag: "Gone" });
      }
      return found.value;
    });

    const startNow = Effect.fn("TriggerTry.startNow")(function* (
      stored: StoredTrigger,
      cause: "manual" | "retry"
    ) {
      const now = new Date(yield* Clock.currentTimeMillis);
      const decision = yield* runs.admit(stored, { _tag: "Due", slot: now });
      if (Either.isLeft(decision)) {
        return yield* refusedAs(decision.left);
      }
      if (decision.right.executor === "native") {
        const start = yield* nativeStart(
          stored,
          { _tag: "Due", slot: now },
          decision.right,
          yield* makeBrandedId(AgentRunId, "arun")
        );
        if (Option.isNone(start)) {
          return yield* refusedAs({ _tag: "Off" });
        }
        const run = yield* runs
          .launch(
            stored.trigger,
            decision.right.member,
            stored.ownerTimeZone,
            start.value
          )
          .pipe(Effect.mapError(launchFailedAs));
        return { runId: run.id };
      }
      const { agent, member: owner } = decision.right;
      const trigger = { ...stored.trigger, routes: [] };
      const zone = yield* scheduleZone(stored.ownerTimeZone);
      const since = Option.match(scheduleOf(trigger.when), {
        onNone: () => now,
        onSome: (schedule) =>
          Either.getOrElse(previousSlot(schedule, zone, now), () => now),
      });
      const run = yield* runs
        .launch(trigger, owner, stored.ownerTimeZone, {
          cause,
          draft: tryDraft(trigger, agent, { since, until: now }),
          fire: { source: null },
          runId: yield* makeBrandedId(AgentRunId, "arun"),
          overlap: false,
        })
        .pipe(Effect.mapError(launchFailedAs));
      return { runId: run.id };
    });

    const runNow = Effect.fn("TriggerTry.runNow")(function* (
      member: Member,
      id: TriggerId
    ) {
      yield* outsideTriggerRuns(member);
      return yield* startNow(yield* writable(member, id), "manual");
    });

    const retry = Effect.fn("TriggerTry.retry")(function* (
      member: Member,
      runId: AgentRunId
    ) {
      yield* outsideTriggerRuns(member);
      const found = yield* runStore.row(runId);
      if (
        Option.isNone(found) ||
        found.value.organizationId !== member.organizationId ||
        found.value.triggerId === null
      ) {
        return yield* new RunNotFound({ message: "No run with that id." });
      }
      const original = found.value;
      const stored = yield* writable(member, original.triggerId as TriggerId);
      if (original.executor === "native") {
        return yield* new HttpApiError.Forbidden();
      }
      if (original.triggerCause === "manual") {
        return yield* startNow(stored, "retry");
      }
      const fired = firedBy(original);
      const decision = yield* runs.admit(stored, fired);
      if (Either.isLeft(decision)) {
        return yield* refusedAs(decision.left);
      }
      const start = yield* startOf(
        stored,
        fired,
        decision.right,
        yield* makeBrandedId(AgentRunId, "arun")
      );
      if (Option.isNone(start)) {
        return yield* new RunNotFound({
          message: "That run can't be retried.",
        });
      }
      const run = yield* runs
        .launch(
          stored.trigger,
          decision.right.member,
          stored.ownerTimeZone,
          start.value
        )
        .pipe(Effect.mapError(launchFailedAs));
      return { runId: run.id };
    });

    return TriggerTry.of({
      retry: (member, runId) =>
        retry(member, runId).pipe(Effect.annotateLogs({ runId })),
      runNow: (member, id) =>
        runNow(member, id).pipe(Effect.annotateLogs({ triggerId: id })),
    });
  })
);
