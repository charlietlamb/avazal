import type { JobQueueShape } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { OrganizationId } from "@avazal/schema/principal";
import { WorkItemId } from "@avazal/schema/tasks/work";
import { Schema } from "effect";

export const WorkCompletionJob = Schema.TaggedStruct("CompleteWorkItem", {
  operationId: Schema.UUID,
});
export const RefreshWorkMergeJob = Schema.TaggedStruct("RefreshWorkMerge", {
  organizationId: OrganizationId,
  workItemId: WorkItemId,
  ruleRevision: Schema.NonNegativeInt,
  linkVersion: Schema.optional(Schema.NonNegativeInt),
});

export const workCompletionEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer<typeof WorkCompletionJob.Type>(queue, {
    annotations: ({ operationId }) => ({ operationId }),
    deduplicationId: ({ operationId }) => operationId,
    encode: Schema.encodeSync(Schema.parseJson(WorkCompletionJob)),
    groupOf: ({ operationId }) => `work:completion:${operationId}`,
    span: "WorkCompletion.enqueue",
  });

export const refreshWorkMergeEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer<typeof RefreshWorkMergeJob.Type>(queue, {
    annotations: ({ workItemId }) => ({ workItemId }),
    deduplicationId: ({ workItemId, ruleRevision, linkVersion }) =>
      `${workItemId}:${ruleRevision}:${linkVersion ?? "rule"}`,
    encode: Schema.encodeSync(Schema.parseJson(RefreshWorkMergeJob)),
    groupOf: ({ workItemId }) => `work:merge:${workItemId}`,
    span: "WorkCompletion.enqueueRefresh",
  });
