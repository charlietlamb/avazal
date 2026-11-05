import { JobQueue, type JobQueueError } from "@avazal/jobs";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Context, Effect, Layer } from "effect";
import {
  type ContactJob,
  contactDeduplicationId,
  contactGroupOf,
  encodeContactJob,
} from "../domain/jobs";

export interface ContactJobsShape {
  readonly enqueue: (job: ContactJob) => Effect.Effect<void, JobQueueError>;
}

export class ContactJobs extends Context.Tag("@avazal/contacts/ContactJobs")<
  ContactJobs,
  ContactJobsShape
>() {}

export const ContactJobsLive = Layer.effect(
  ContactJobs,
  Effect.gen(function* () {
    const enqueue = makeEnqueuer(yield* JobQueue, {
      span: "ContactJobs.enqueue",
      encode: encodeContactJob,
      groupOf: contactGroupOf,
      deduplicationId: contactDeduplicationId,
      annotations: (job: ContactJob) => ({
        accountId: job.accountId,
        job: job._tag,
      }),
    });
    return ContactJobs.of({ enqueue });
  })
);
