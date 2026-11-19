import { Database } from "@avazal/db/client";
import { workDevelopment, workItem } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { JobQueue } from "@avazal/jobs";
import type { WorkMergeBaseline } from "@avazal/schema/tasks/work-completion";
import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { and, eq } from "drizzle-orm";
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
import { workCompletionEnqueuer } from "./work-completion-jobs";

type DevelopmentRow = typeof workDevelopment.$inferSelect;
type ItemRow = typeof workItem.$inferSelect;
const query = tracedQuery("WorkMergeObserver");

const selectedActivePull = (projection: WorkDevelopment) => {
  if (projection.attention) {
    return;
  }
  return projection.pulls.find(
    ({ id, state }) =>
      id === projection.selectedPullId &&
      (state === "merged" || (state === "open" && !projection.branchesDeleted))
  );
};

const samePull = (baseline: WorkMergeBaseline, pull: WorkPull) =>
  baseline.pullId === pull.id &&
  baseline.base === pull.base &&
  baseline.head === pull.head &&
  baseline.headRepositoryId === pull.headRepositoryId;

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

const currentDevelopment = async (
  tx: CompletionTransaction,
  target: DevelopmentRow,
  now: Date
) => {
  const [current] = await tx
    .select({ id: workDevelopment.workItemId })
    .from(workDevelopment)
    .where(
      and(
        eq(workDevelopment.workItemId, target.workItemId),
        eq(workDevelopment.organizationId, target.organizationId),
        eq(workDevelopment.revision, target.revision),
        eq(workDevelopment.observedAt, now)
      )
    )
    .for("share");
  return current !== undefined;
};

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

export const makeWorkMergeObserver = Effect.gen(function* () {
  const db = yield* Database;
  const enqueue = workCompletionEnqueuer(yield* JobQueue);
  const source = yield* makeWorkCompletionSource;
  const items = workItemsStore(db);

  const record = (
    target: DevelopmentRow,
    pull: WorkPull,
    ruleRevision: number,
    fieldId: string,
    now: Date
  ) =>
    query("record")(() =>
      db.transaction(async (tx) => {
        const item = await lockCompletionItem(tx, target);
        if (!item) {
          return;
        }
        const actorId = mergeActor(item, ruleRevision, now);
        if (!actorId) {
          return;
        }
        if (!(await currentDevelopment(tx, target, now))) {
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
      })
    );

  return (target: DevelopmentRow, projection: WorkDevelopment, now: Date) =>
    Effect.gen(function* () {
      const pull = selectedActivePull(projection);
      if (!pull) {
        return;
      }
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
      const op = yield* record(target, pull, item.mergeRevision, fieldId, now);
      if (op?.state === "queued") {
        yield* enqueue({ _tag: "CompleteWorkItem", operationId: op.id }).pipe(
          Effect.ignoreLogged
        );
      }
    }).pipe(Effect.withSpan("WorkMergeObserver.observe"));
});
