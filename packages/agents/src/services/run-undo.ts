import { Database } from "@avazal/db/client";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { NotUndoable } from "@avazal/schema/agents/runs/decisions-api";
import { undoableSteps } from "@avazal/schema/agents/runs/describe";
import { RunNotFound } from "@avazal/schema/agents/runs/errors";
import type { UndoToken } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  emptyTranscript,
  type Step,
} from "@avazal/schema/agents/runs/transcript";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Either, Layer, Option } from "effect";
import { requesterOf } from "../repositories/requesters";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

export class RunEffects extends Context.Tag("@avazal/agents/RunEffects")<
  RunEffects,
  {
    readonly revert: (
      member: Member,
      token: UndoToken
    ) => Effect.Effect<void, NotUndoable>;
  }
>() {}

export interface RunUndoShape {
  readonly run: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<void, RunNotFound | NotUndoable>;
  readonly step: (
    member: Member,
    runId: AgentRunId,
    stepId: string
  ) => Effect.Effect<void, RunNotFound | NotUndoable>;
}

export class RunUndo extends Context.Tag("@avazal/agents/RunUndo")<
  RunUndo,
  RunUndoShape
>() {}

const notUndoable = (message: string) => new NotUndoable({ message });

export const RunUndoLive = Layer.effect(
  RunUndo,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    const revert = (member: Member, token: UndoToken) =>
      Effect.flatMap(
        Effect.serviceOption(RunEffects),
        Option.match({
          onNone: () => Effect.fail(notUndoable("Avazal can't undo this yet.")),
          onSome: (service) => service.revert(member, token),
        })
      );

    const opened = (member: Member, runId: AgentRunId) =>
      Effect.gen(function* () {
        const row = yield* Effect.flatten(store.find(member, runId)).pipe(
          Effect.mapError(
            () => new RunNotFound({ message: "No run with that id is yours." })
          )
        );
        const events = yield* store.events(row.organizationId, row.id, 0);
        const { name } = yield* requesterOf(db, member);
        return { row, by: name, transcript: foldAll(emptyTranscript, events) };
      });

    const undoOne = (member: Member, row: RunRow, by: string, step: Step) =>
      Effect.zipRight(
        revert(member, step.undo as UndoToken),
        store.append(row, [
          {
            event: { _tag: "Undone", stepId: RunStepId.make(step.id), by },
            key: `undo:${step.id}`,
          },
        ])
      );

    const step = Effect.fn("RunUndo.step")(function* (
      member: Member,
      runId: AgentRunId,
      stepId: string
    ) {
      const { row, by, transcript } = yield* opened(member, runId);
      const target = undoableSteps(transcript).find(
        (candidate) => candidate.id === stepId
      );
      if (target === undefined) {
        return yield* notUndoable("That step can't be undone.");
      }
      yield* undoOne(member, row, by, target);
    });

    const run = Effect.fn("RunUndo.run")(function* (
      member: Member,
      runId: AgentRunId
    ) {
      const { row, by, transcript } = yield* opened(member, runId);
      const steps = undoableSteps(transcript);
      if (transcript.state !== "done" || steps.length === 0) {
        return yield* notUndoable(
          "Only a finished run with Avazal changes can be undone."
        );
      }
      const results = yield* Effect.forEach(steps, (target) =>
        Effect.either(undoOne(member, row, by, target))
      );
      if (results.some(Either.isLeft)) {
        return yield* notUndoable(
          "Some changes couldn't be undone. Try again to finish."
        );
      }
      yield* store.append(row, [
        { event: { _tag: "StateChanged", state: "undone" }, key: "undone" },
      ]);
    });

    return RunUndo.of({ run, step });
  })
);
