import { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer, Match } from "effect";
import type { ContactJob } from "../domain/jobs";
import { ContactJobs } from "./contact-jobs";
import { ContactProjection } from "./contact-projection";

export class ContactJobHandler extends Context.Tag(
  "@avazal/contacts/ContactJobHandler"
)<
  ContactJobHandler,
  {
    readonly handle: (job: ProjectionJob) => Effect.Effect<void, Transient>;
  }
>() {}

type ProjectionJob = Exclude<
  ContactJob,
  { readonly _tag: "ForgetPeople" | "SyncPeople" }
>;

export const ContactReadyMessages = Layer.effectContext(
  Effect.gen(function* () {
    const ready = yield* ReadyMessages;
    const jobs = yield* ContactJobs;
    const projection = yield* ContactProjection;
    const handle = (job: ProjectionJob) =>
      Match.valueTags(job, {
        ProjectContacts: ({ accountId, messageIds, priority }) =>
          projection
            .recordFromMessages(accountId, messageIds)
            .pipe(
              Effect.zipRight(ready.notify(accountId, messageIds, priority))
            ),
        BackfillContacts: ({ accountId }) =>
          projection
            .backfill(accountId)
            .pipe(Effect.zipRight(ready.backfillCompleted(accountId))),
        ProjectMeetings: ({ accountId }) =>
          projection.recordMeetings(accountId),
      }).pipe(Effect.withSpan("ContactJobHandler.handle"));
    const dispatch = (job: ProjectionJob) =>
      jobs
        .enqueue(job)
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("contact job not queued, running inline").pipe(
              Effect.annotateLogs({ reason: error.reason, job: job._tag }),
              Effect.zipRight(handle(job))
            )
          )
        );
    return Context.make(
      ReadyMessages,
      ReadyMessages.of({
        ...ready,
        notify: (accountId, messageIds, priority) =>
          dispatch({
            _tag: "ProjectContacts",
            accountId,
            messageIds,
            priority,
          }),
        backfillCompleted: (accountId) =>
          dispatch({ _tag: "BackfillContacts", accountId }),
      })
    ).pipe(Context.add(ContactJobHandler, ContactJobHandler.of({ handle })));
  })
);
