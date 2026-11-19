import type { JobQueueShape } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Schema } from "effect";

export const GithubDeliveryJob = Schema.TaggedStruct(
  "ReconcileGithubDelivery",
  {
    deliveryId: Schema.UUID,
  }
);

const encode = Schema.encodeSync(Schema.parseJson(GithubDeliveryJob));

export const githubDeliveryEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer(queue, {
    annotations: ({ deliveryId }) => ({ deliveryId }),
    deduplicationId: ({ deliveryId }) => deliveryId,
    encode,
    groupOf: ({ deliveryId }) => `github:delivery:${deliveryId}`,
    span: "GithubJobs.enqueue",
  });
