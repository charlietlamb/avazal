import { expect } from "bun:test";
import { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { ReadyMessagesLive } from "../../src/services/outbox/ready-messages-live";
import {
  ClassifyHarness,
  classify,
  jev,
  scriptJev,
} from "../classification/classify-harness";
import { classificationOf, deliver, seedAccount } from "../mail-seed";
import { drainLane } from "./ai-jobs";

const DAY_MINUTES = 24 * 60;

const Harness = ReadyMessagesLive.pipe(Layer.provideMerge(ClassifyHarness));

it.live(Harness, 60_000)("ready sweep", (it) => {
  it.effect(
    "queues backfilled inbound mail from the last 7 days that never got a body on the backfill lane, from its subject and snippet",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const { accountId } = yield* seedAccount("sweep");
        scriptJev({ "Term sheet": { needs_reply: 0.9 } });
        const backfilled = yield* deliver(accountId, {
          id: "sw1",
          threadId: "t-sw1",
          from: "Maya <maya@fund.example>",
          subject: "Term sheet",
          text: "Can you sign by Friday?",
          minutesAgo: 3 * DAY_MINUTES,
          bodyFetched: false,
        });
        yield* deliver(accountId, {
          id: "sw2",
          threadId: "t-sw2",
          from: "Maya <maya@fund.example>",
          subject: "Too old",
          text: "Last month",
          minutesAgo: 20 * DAY_MINUTES,
          bodyFetched: false,
        });
        yield* deliver(accountId, {
          id: "sw3",
          threadId: "t-sw3",
          from: "Olive Owner <owner@acme.test>",
          to: "Maya <maya@fund.example>",
          subject: "Dinner",
          text: "On it",
          labelIds: ["SENT"],
          minutesAgo: 2 * DAY_MINUTES,
          bodyFetched: false,
        });

        const ready = yield* ReadyMessages;
        const swept = yield* ready.sweep();
        expect(yield* ready.sweep()).toBe(0);
        const jobs = yield* drainLane("backfill");
        for (const job of jobs) {
          if (job._tag === "Classify") {
            yield* classify(job.accountId, job.messageId);
          }
        }

        expect(swept).toBe(1);
        expect(jobs).toEqual([
          {
            _tag: "Classify",
            accountId,
            messageId: backfilled,
            lane: "backfill",
          },
        ]);
        expect(
          jev
            .calls()
            .map(
              (call) =>
                (call.state as { email: { body_excerpt: string } }).email
                  .body_excerpt
            )
        ).toEqual(["Term sheet\n\nCan you sign by Friday?"]);
        expect((yield* classificationOf(backfilled))[0]?.tab).toBe(
          "needs_reply"
        );
      })
  );
});
