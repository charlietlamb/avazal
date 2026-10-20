import { expect } from "bun:test";
import type { MailAccountId } from "@avazal/mail/account";
import { ReadyMessages } from "@avazal/mail/ready-messages";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { Inbox } from "../src/services/inbox";
import { ReadyMessagesLive } from "../src/services/ready-messages-live";
import { drainLane } from "./ai-jobs";
import { classify, jev, LabelHarness, scriptJev } from "./label-harness";
import { classificationOf, deliver, seedAccount } from "./mail-seed";

const Harness = ReadyMessagesLive.pipe(Layer.provideMerge(LabelHarness));

const MAYA = "Maya <maya@fund.example>";
const OWNER = "Olive Owner <owner@acme.test>";

const threadRow = (organizationId: string, threadId: string) =>
  Effect.flatMap(Inbox, (inbox) =>
    inbox.thread(organizationId, `mthr_${threadId}`)
  ).pipe(
    Effect.map((detail) => ({
      tab: detail?.thread.tab,
      fromEmail: detail?.thread.fromEmail,
      messages: detail?.messages.map((message) => message.id),
    }))
  );

const sweptMessages = Effect.gen(function* () {
  yield* (yield* ReadyMessages).sweep();
  return (yield* drainLane("backfill")).map((job) => job.messageId);
});

const drainQueues = Effect.all([drainLane("realtime"), drainLane("backfill")]);

const termSheet = (accountId: MailAccountId, threadId: string) =>
  deliver(accountId, {
    id: `${threadId}-in`,
    threadId,
    from: MAYA,
    subject: "Term sheet",
    text: "Can you sign by Friday?",
    minutesAgo: 30,
  });

it.live(Harness, 60_000)("thread state", (it) => {
  it.effect(
    "a Gmail draft in the thread is never classified and leaves the tab and counterpart alone",
    () =>
      Effect.gen(function* () {
        jev.reset();
        scriptJev({ "Term sheet": { needs_reply: 0.9 } });
        const { accountId, organizationId } = yield* seedAccount("gdraft");
        const inbound = yield* termSheet(accountId, "t-gd");
        yield* classify(accountId, inbound);
        const draft = yield* deliver(accountId, {
          id: "t-gd-draft",
          threadId: "t-gd",
          from: OWNER,
          to: "Lee <lee@elsewhere.example>",
          subject: "Re: Term sheet",
          text: "Half-written reply",
          labelIds: ["DRAFT"],
          minutesAgo: 10,
        });
        const pending = yield* deliver(accountId, {
          id: "t-gd-other",
          threadId: "t-gd-other",
          from: MAYA,
          subject: "Dinner",
          text: "Free Thursday?",
          minutesAgo: 10,
        });
        yield* drainQueues;

        expect(yield* classify(accountId, draft)).toBe("skipped");
        expect(yield* classificationOf(draft)).toEqual([]);
        expect(yield* sweptMessages).toEqual([pending]);
        expect(yield* threadRow(organizationId, "t-gd")).toEqual({
          tab: "needs_reply",
          fromEmail: "maya@fund.example",
          messages: [inbound],
        });
      })
  );
});
