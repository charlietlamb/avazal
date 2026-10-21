import { JobQueue } from "@avazal/jobs";
import { Context, Effect, Layer } from "effect";
import {
  type ContactJob,
  contactDeduplicationId,
  contactGroupOf,
  encodeContactJob,
} from "../domain/jobs";

export interface ContactJobsShape {
  readonly enqueue: (job: ContactJob) => Effect.Effect<void>;
}

export class ContactJobs extends Context.Tag("@avazal/contacts/ContactJobs")<
  ContactJobs,
  ContactJobsShape
>() {}

export const ContactJobsLive = Layer.effect(
  ContactJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return ContactJobs.of({
      enqueue: (job) =>
        queue
          .send({
            groupId: contactGroupOf(job),
            deduplicationId: contactDeduplicationId(job),
            body: encodeContactJob(job),
          })
          .pipe(
            Effect.catchAll((error) =>
              Effect.logWarning("contact projection not queued").pipe(
                Effect.annotateLogs({ reason: error.reason })
              )
            ),
            Effect.withSpan("ContactJobs.enqueue"),
            Effect.annotateLogs({ accountId: job.accountId, job: job._tag })
          ),
    });
  })
);
