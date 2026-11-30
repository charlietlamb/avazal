import { RunStore } from "@avazal/agents/repositories/run-store";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  AgentUnavailable,
  TriggerNotFound,
} from "@avazal/schema/ambient/triggers/errors";
import type { AdmitRefusal } from "@avazal/schema/ambient/triggers/fired";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import type { TriggerRunStarted } from "@avazal/schema/public/triggers";
import { HttpApiError } from "@effect/platform";
import { Clock, Context, Effect, Either, Layer, Option } from "effect";
import { scheduleZone } from "../../domain/triggers/schedule";
import { TriggerStore } from "../../repositories/trigger-store";
import { requireWrite, Triggers } from "../triggers";
import { tryDraft } from "./trigger-packet";
import { type LaunchError, TriggerRuns } from "./trigger-runs";

type TryError = TriggerNotFound | AgentUnavailable | HttpApiError.Forbidden;

export interface TriggerTryShape {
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

    const runNow = Effect.fn("TriggerTry.runNow")(function* (
      member: Member,
      id: TriggerId
    ) {
      if (yield* insideTriggerRun(member)) {
        return yield* new HttpApiError.Forbidden();
      }
      const visible = yield* triggers.get(member, id);
      yield* requireWrite(member, visible.scope, visible.ownerId);
      const found = yield* store.load(id);
      if (Option.isNone(found)) {
        return yield* refusedAs({ _tag: "Gone" });
      }
      const stored = found.value;
      const now = new Date(yield* Clock.currentTimeMillis);
      const decision = yield* runs.admit(stored, { _tag: "Due", slot: now });
      if (Either.isLeft(decision)) {
        return yield* refusedAs(decision.left);
      }
      const { agent, member: owner } = decision.right;
      const trigger = { ...stored.trigger, routes: [] };
      const { when } = trigger;
      const since =
        when._tag === "Schedule"
          ? Either.getOrElse(
              previousSlot(
                when,
                yield* scheduleZone(stored.ownerTimeZone),
                now
              ),
              () => now
            )
          : now;
      const run = yield* runs
        .launch(trigger, owner, stored.ownerTimeZone, {
          draft: tryDraft(trigger, agent, { since, until: now }),
          fire: { source: null },
          runId: yield* makeBrandedId(AgentRunId, "arun"),
          overlap: false,
        })
        .pipe(Effect.mapError(launchFailedAs));
      return { runId: run.id };
    });

    return TriggerTry.of({
      runNow: (member, id) =>
        runNow(member, id).pipe(Effect.annotateLogs({ triggerId: id })),
    });
  })
);
