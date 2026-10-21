import type { Transient } from "@avazal/mail/errors";
import { ReadyMessages } from "@avazal/mail/ready-messages";
import { Context, Effect, Layer, Match } from "effect";
import type { ContactJob } from "../domain/jobs";
import { ContactJobs } from "./contact-jobs";
import { ContactProjection } from "./contact-projection";

export class ContactJobHandler extends Context.Tag(
  "@avazal/contacts/ContactJobHandler"
)<
  ContactJobHandler,
  { readonly handle: (job: ContactJob) => Effect.Effect<void, Transient> }
>() {}

export const ContactReadyMessages = Layer.effectContext(
  Effect.gen(function* () {
    const ready = yield* ReadyMessages;
    const jobs = yield* ContactJobs;
    const projection = yield* ContactProjection;
    const handle = (job: ContactJob) =>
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
      }).pipe(Effect.withSpan("ContactJobHandler.handle"));
    return Context.make(
      ReadyMessages,
      ReadyMessages.of({
        ...ready,
        notify: (accountId, messageIds, priority) =>
          jobs.enqueue({
            _tag: "ProjectContacts",
            accountId,
            messageIds,
            priority,
          }),
        backfillCompleted: (accountId) =>
          jobs.enqueue({ _tag: "BackfillContacts", accountId }),
      })
    ).pipe(Context.add(ContactJobHandler, ContactJobHandler.of({ handle })));
  })
);
