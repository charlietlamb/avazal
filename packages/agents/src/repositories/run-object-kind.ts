import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { stepVerb } from "@avazal/schema/agents/runs/describe";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import {
  emptyTranscript,
  type Transcript,
} from "@avazal/schema/agents/runs/transcript";
import { objectKind, summariesByRef } from "@avazal/schema/refs/object-kinds";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { runUrl } from "@avazal/schema/refs/parsers/avazal";
import { inArray } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";
import type { RunRow } from "./run-rows";
import { viewOf } from "./run-rows";
import { RunStore } from "./run-store";

const currentStep = (transcript: Transcript) => {
  const step = transcript.parts
    .findLast((part) => part._tag === "Steps")
    ?.steps.at(-1);
  return step === undefined ? null : `${stepVerb(step)} ${step.title}`;
};

export const makeRunObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* RunStore;

  const requesterNames = (rows: readonly RunRow[]) =>
    Effect.promise(() =>
      db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(
          inArray(
            user.id,
            rows.map((row) => row.requesterUserId)
          )
        )
    ).pipe(Effect.map((users) => new Map(users.map((u) => [u.id, u.name]))));

  const summaryOf = (
    row: RunRow,
    requester: string,
    transcript: Transcript
  ): ObjectSummary => {
    const view = viewOf(row);
    return {
      _tag: "Run",
      id: view.id,
      url: runUrl(view.id),
      title: view.title,
      harness: view.harness,
      state: view.state,
      target: view.target?.label ?? null,
      requester,
      source: view.source,
      step: currentStep(transcript),
      startedAt: view.createdAt,
      updatedAt: view.updatedAt,
    };
  };

  return objectKind({
    prefix: "arun",
    tags: [],
    search: () => Effect.succeed([]),
    resolve: (viewer, refs) =>
      Effect.gen(function* () {
        const rows = Arr.getSomes(
          yield* Effect.forEach(refs, ({ id }) =>
            Effect.map(
              store.row(id),
              Option.filter(
                ({ organizationId }) => organizationId === viewer.organizationId
              )
            )
          )
        );
        const names = yield* requesterNames(rows);
        const summaries = new Map(
          yield* Effect.forEach(rows, (row) =>
            Effect.map(
              store.events(row.organizationId, row.id, 0),
              (events) =>
                [
                  row.id,
                  summaryOf(
                    row,
                    names.get(row.requesterUserId) ?? "Someone",
                    foldAll(emptyTranscript, events)
                  ),
                ] as const
            )
          )
        );
        return summariesByRef(refs, ({ id }) => summaries.get(id));
      }).pipe(Effect.withSpan("RunObjectKind.resolve")),
  });
});
