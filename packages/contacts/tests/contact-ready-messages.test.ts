import { expect, test } from "bun:test";
import { JobQueue, JobQueueError } from "@avazal/jobs";
import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { ReadyMessages } from "@avazal/mail/ready-messages";
import { Effect, Layer } from "effect";
import { ContactJobsLive } from "../src/services/contact-jobs";
import { ContactProjection } from "../src/services/contact-projection";
import { ContactReadyMessages } from "../src/services/contact-ready-messages";

test("projects and notifies inline when the contact job cannot be queued", async () => {
  const calls: string[] = [];
  const layer = ContactReadyMessages.pipe(
    Layer.provide(
      Layer.succeed(
        ReadyMessages,
        ReadyMessages.of({
          notify: () => Effect.sync(() => calls.push("notify")),
          backfillCompleted: () => Effect.sync(() => calls.push("backfilled")),
          sweep: () => Effect.succeed(0),
        })
      )
    ),
    Layer.provide(
      ContactJobsLive.pipe(
        Layer.provide(
          Layer.succeed(
            JobQueue,
            JobQueue.of({
              consume: () => Effect.void,
              send: () =>
                Effect.fail(
                  new JobQueueError({ reason: "queue down", cause: null })
                ),
              sendBatch: () =>
                Effect.fail(
                  new JobQueueError({ reason: "queue down", cause: null })
                ),
            })
          )
        )
      )
    ),
    Layer.provide(
      Layer.succeed(
        ContactProjection,
        ContactProjection.of({
          forgetPeople: () => Effect.void,
          backfill: () =>
            Effect.sync(() => calls.push("backfill")).pipe(Effect.as(0)),
          merge: () => Effect.void,
          recompute: () => Effect.void,
          recordMeetings: () => Effect.void,
          recordFromMessages: () => Effect.sync(() => calls.push("record")),
        })
      )
    )
  );
  await Effect.gen(function* () {
    const ready = yield* ReadyMessages;
    const account = MailAccountId.make("macc_x");
    yield* ready.notify(account, [MailMessageId.make("mmsg_x")], "realtime");
    yield* ready.backfillCompleted(account);
  }).pipe(Effect.provide(layer), Effect.runPromise);

  expect(calls).toEqual(["record", "notify", "backfill", "backfilled"]);
});
