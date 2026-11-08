import { expect } from "bun:test";
import { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import {
  ThreadActions,
  ThreadActionsLive,
} from "@avazal/mail/services/threads/thread-actions";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { Classifier } from "../../src/services/classification/classify";
import { ReadyMessagesLive } from "../../src/services/outbox/ready-messages-live";
import { classificationOf, deliver, seedAccount } from "../mail-seed";
import { drainLane } from "../pipeline/ai-jobs";
import { pipelineHarness } from "../pipeline/pipeline-harness";

const Harness = ThreadActionsLive.pipe(
  Layer.provideMerge(pipelineHarness(ReadyMessagesLive))
);

const classify = (accountId: MailAccountId, messageId: string) =>
  Effect.flatMap(Classifier, (classifier) =>
    classifier.classify({
      _tag: "Classify",
      accountId,
      messageId: messageId as never,
    })
  );

it.live(Harness, 60_000)("spam and trash", (it) => {
  it.effect(
    "spam and trash stay unclassified and unswept, and rescuing spam classifies it",
    () =>
      Effect.gen(function* () {
        const { accountId, organizationId, userId } =
          yield* seedAccount("spam");
        const spam = yield* deliver(accountId, {
          id: "sp-spam",
          threadId: "t-spam",
          from: "Maya <maya@fund.example>",
          subject: "Term sheet",
          text: "Can you sign by Friday?",
          labelIds: ["SPAM", "UNREAD"],
        });
        const trash = yield* deliver(accountId, {
          id: "sp-trash",
          threadId: "t-trash",
          from: "Maya <maya@fund.example>",
          subject: "Old term sheet",
          text: "Ignore the old one.",
          labelIds: ["TRASH"],
        });
        const inbox = yield* deliver(accountId, {
          id: "sp-inbox",
          threadId: "t-inbox",
          from: "Maya <maya@fund.example>",
          subject: "Dinner",
          text: "Free Thursday?",
        });
        yield* Effect.all([drainLane("realtime"), drainLane("backfill")]);

        expect(yield* classify(accountId, spam)).toBe("skipped");
        expect(yield* classify(accountId, trash)).toBe("skipped");
        expect(yield* classificationOf(spam)).toEqual([]);
        expect(yield* classificationOf(trash)).toEqual([]);
        yield* (yield* ReadyMessages).sweep();
        expect(
          (yield* drainLane("backfill")).map((job) => job.messageId)
        ).toEqual([inbox]);

        const rescued = yield* (yield* ThreadActions).apply(
          { organizationId, userId },
          "mthr_t-spam",
          "notSpam"
        );
        const queued = yield* drainLane("realtime");
        for (const job of queued) {
          yield* classify(job.accountId, job.messageId);
        }

        expect(rescued).toBe(true);
        expect(queued).toEqual([
          { _tag: "Classify", accountId, messageId: spam },
        ]);
        expect(yield* classificationOf(spam)).toEqual([
          {
            tab: "needs_reply",
            source: "jev",
            fromPerson: 0.875,
            needsReply: 0.75,
            model: "jev-memory",
          },
        ]);
      })
  );
});
