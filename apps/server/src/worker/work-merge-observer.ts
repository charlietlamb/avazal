import { Shipments } from "@avazal/ambient/ports/shipments";
import { Database } from "@avazal/db/client";
import { type workDevelopment, workItem } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { JobQueue } from "@avazal/jobs";
import type { WorkMergeBaseline } from "@avazal/schema/tasks/work-completion";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { Effect, Option } from "effect";
import {
  completionField,
  makeWorkCompletionSource,
} from "../routes/work-completion-source";
import {
  type CompletionTransaction,
  completionItem,
  enqueueWorkCompletion,
  lockCompletionItem,
} from "../routes/work-completion-store";
import { workItemsStore } from "../routes/work-items-store";
import { CompletionWake } from "./due-wakes";
import { mergedShipment } from "./github-projection";
import { publishGithubObservation } from "./github-reconciliation-store";
import { workCompletionEnqueuer } from "./work-completion-jobs";

type DevelopmentRow = typeof workDevelopment.$inferSelect;
type ItemRow = typeof workItem.$inferSelect;
const query = tracedQuery("WorkMergeObserver");

const selectedActivePull = (projection: WorkDevelopment) => {
  if (projection.selectionDisputed || projection.attention) {
    return;
  }
  return projection.pulls.find(
    ({ id, state }) =>
      id === projection.selectedPullId &&
      (state === "merged" || (state === "open" && !projection.branchesDeleted))
  );
};

const samePull = (baseline: WorkMergeBaseline, pull: WorkPull) =>
  baseline.pullId === pull.id && baseline.base === pull.base;

const timestampSeconds = (isoTime: string) =>
  Math.floor(Date.parse(isoTime) / 1000);

export const eligibleMerge = (
  baseline: WorkMergeBaseline,
  pull: WorkPull,
  repositoryId: string,
  fieldId: string
) =>
  pull.state === "merged" &&
  pull.mergedAt !== null &&
  pull.mergeSha !== null &&
  baseline.repositoryId === repositoryId &&
  baseline.fieldId === fieldId &&
  samePull(baseline, pull) &&
  timestampSeconds(pull.mergedAt) >= timestampSeconds(baseline.boundAt);

const mergeActor = (item: ItemRow, ruleRevision: number, now: Date) =>
  item.mergeEnabled &&
  item.mergeRevision === ruleRevision &&
  item.mergeEnabledAt &&
  item.mergeEnabledAt <= now
    ? item.mergeActorId
    : null;

const baselineFor = (
  item: ItemRow,
  ruleRevision: number,
  linkRevision: number
) =>
  item.mergeBaseline?.ruleRevision === ruleRevision &&
  item.mergeBaseline.linkRevision === linkRevision
    ? item.mergeBaseline
    : undefined;

const bindOpenPull = async (
  tx: CompletionTransaction,
  target: DevelopmentRow,
  pull: WorkPull,
  ruleRevision: number,
  fieldId: string,
  now: Date
) => {
  if (pull.state !== "open") {
    return;
  }
  await tx
    .update(workItem)
    .set({
      mergeBaseline: {
        ruleRevision,
        linkRevision: target.revision,
        repositoryId: target.repositoryId,
        pullId: pull.id,
        base: pull.base,
        head: pull.head,
        headRepositoryId: pull.headRepositoryId,
        fieldId,
        boundAt: now.toISOString(),
      },
    })
    .where(completionItem(target));
};

interface VerifiedPull {
  readonly actorId: string;
  readonly fieldId: string;
  readonly pull: WorkPull;
  readonly ruleRevision: number;
}

const applyVerifiedPull = async (
  tx: CompletionTransaction,
  item: ItemRow,
  target: DevelopmentRow,
  { pull, ruleRevision, fieldId, actorId }: VerifiedPull,
  now: Date
) => {
  if (mergeActor(item, ruleRevision, now) !== actorId) {
    return;
  }
  const baseline = baselineFor(item, ruleRevision, target.revision);
  if (!baseline) {
    await bindOpenPull(tx, target, pull, ruleRevision, fieldId, now);
    return;
  }
  if (!eligibleMerge(baseline, pull, target.repositoryId, fieldId)) {
    return;
  }
  return enqueueWorkCompletion(
    tx,
    item,
    {
      organizationId: target.organizationId,
      workItemId: target.workItemId,
      actorId,
      conversationId: target.conversationId,
      fieldId,
      causeKey: `merge:${ruleRevision}:${target.revision}:${pull.id}:${pull.mergeSha}`,
      origin: "merge",
      desired: true,
      ruleRevision,
      linkRevision: target.revision,
      pullNumber: pull.number,
    },
    item.completionVersion,
    now
  );
};

export const makeWorkMergeObserver = Effect.gen(function* () {
  const db = yield* Database;
  const shipments = yield* Shipments;
  const enqueue = workCompletionEnqueuer(yield* JobQueue);
  const completionWake = yield* CompletionWake;
  const source = yield* makeWorkCompletionSource;
  const items = workItemsStore(db);

  const publish = (
    target: DevelopmentRow,
    projection: WorkDevelopment,
    now: Date,
    verified?: VerifiedPull
  ) =>
    query("publish")(() =>
      db.transaction(async (tx) => {
        const item = await lockCompletionItem(tx, target);
        if (!item) {
          return { published: [] };
        }
        const published = await publishGithubObservation(
          tx,
          target,
          projection,
          now
        );
        if (published.length === 0 || !verified) {
          return { published };
        }
        const operation = await applyVerifiedPull(
          tx,
          item,
          target,
          verified,
          now
        );
        return { published, operation };
      })
    );

  const verify = (target: DevelopmentRow, pull: WorkPull) =>
    Effect.gen(function* () {
      const item = yield* items.find(target.organizationId, target.workItemId);
      if (!(item?.mergeEnabled && item.mergeActorId)) {
        return;
      }
      const live = yield* source
        .read({
          actorId: item.mergeActorId,
          organizationId: target.organizationId,
          workItemId: target.workItemId,
          conversationId: target.conversationId,
        })
        .pipe(Effect.either, Effect.timeoutOption("20 seconds"));
      const read = Option.getOrUndefined(live);
      const fieldId =
        read?._tag === "Right" ? completionField(read.right.source) : undefined;
      if (!fieldId) {
        return;
      }
      return {
        pull,
        fieldId,
        actorId: item.mergeActorId,
        ruleRevision: item.mergeRevision,
      };
    });

  return (target: DevelopmentRow, projection: WorkDevelopment, now: Date) =>
    Effect.gen(function* () {
      const pull = selectedActivePull(projection);
      const verified = pull ? yield* verify(target, pull) : undefined;
      const { published, operation } = yield* publish(
        target,
        projection,
        now,
        verified
      );
      const shipment =
        published.length > 0
          ? mergedShipment(target.projection, projection, now)
          : undefined;
      if (shipment) {
        yield* shipments.shipped(target.organizationId, shipment);
      }
      if (operation?.state === "queued") {
        yield* completionWake.nudge;
        yield* enqueue({
          _tag: "CompleteWorkItem",
          operationId: operation.id,
        }).pipe(Effect.ignoreLogged);
      }
      return published;
    }).pipe(Effect.withSpan("WorkMergeObserver.publish"));
});
