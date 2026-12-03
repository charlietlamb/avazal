import type { JobQueueShape } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Schema } from "effect";

export const GithubDeliveryJob = Schema.TaggedStruct(
  "ReconcileGithubDelivery",
  {
    deliveryId: Schema.UUID,
  }
);

export const GithubMatchJob = Schema.TaggedStruct("MatchGithubDelivery", {
  deliveryId: Schema.UUID,
  installationId: Schema.String,
});

const encode = Schema.encodeSync(Schema.parseJson(GithubDeliveryJob));
const encodeMatch = Schema.encodeSync(Schema.parseJson(GithubMatchJob));

export const GithubJob = Schema.Union(GithubDeliveryJob, GithubMatchJob);
export type GithubJob = typeof GithubJob.Type;
export const isGithubJob = Schema.is(GithubJob);

export const githubDeliveryEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer(queue, {
    annotations: ({ deliveryId }) => ({ deliveryId }),
    deduplicationId: ({ deliveryId }) => deliveryId,
    encode,
    groupOf: ({ deliveryId }) => `github:delivery:${deliveryId}`,
    span: "GithubJobs.enqueue",
  });

export const githubMatchEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer(queue, {
    annotations: ({ deliveryId }) => ({ deliveryId }),
    deduplicationId: ({ deliveryId }) => `match:${deliveryId}`,
    encode: encodeMatch,
    groupOf: ({ installationId }) => `github:installation:${installationId}`,
    span: "GithubJobs.enqueueMatch",
  });
