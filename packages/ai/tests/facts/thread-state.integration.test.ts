import { expect } from "bun:test";
import { ContactProjection } from "@avazal/contacts/services/contact-projection";
import { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { Inbox } from "../../src/services/inbox";
import { ReadyMessagesLive } from "../../src/services/outbox/ready-messages-live";
import {
  classify,
  jev,
  LabelHarness,
  scriptJev,
} from "../labels/label-harness";
import { classificationOf, deliver, seedAccount } from "../mail-seed";
import { drainLane } from "../pipeline/ai-jobs";

const Harness = ReadyMessagesLive.pipe(Layer.provideMerge(LabelHarness));

const DAY_MINUTES = 24 * 60;
const MAYA = "Maya <maya@fund.example>";
const OWNER = "Olive Owner <owner@acme.test>";

const threadRow = (viewer: Session, threadId: string) =>
  Effect.flatMap(Inbox, (inbox) =>
    inbox.thread(viewer, `mthr_${threadId}`)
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
        const { accountId, organizationId, userId } =
          yield* seedAccount("gdraft");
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
        expect(yield* threadRow({ organizationId, userId }, "t-gd")).toEqual({
          tab: "needs_reply",
          fromEmail: "maya@fund.example",
          messages: [inbound],
        });
      })
  );

  it.effect("a note to self is not waiting on anyone", () =>
    Effect.gen(function* () {
      const { accountId, organizationId, userId } =
        yield* seedAccount("selfnote");
      yield* deliver(accountId, {
        id: "t-self-note",
        threadId: "t-self",
        from: OWNER,
        to: OWNER,
        subject: "Passport renewal",
        text: "Remember to renew before March",
        labelIds: ["SENT", "INBOX"],
        minutesAgo: 3 * DAY_MINUTES,
      });

      expect((yield* threadRow({ organizationId, userId }, "t-self")).tab).toBe(
        "other"
      );
    })
  );

  it.effect(
    "an out-of-office reply to my last message keeps the thread waiting",
    () =>
      Effect.gen(function* () {
        const { accountId, organizationId, userId } = yield* seedAccount("ooo");
        yield* deliver(accountId, {
          id: "t-ooo-sent",
          threadId: "t-ooo",
          from: OWNER,
          to: MAYA,
          subject: "Term sheet",
          text: "Here is the signed copy.",
          labelIds: ["SENT"],
          minutesAgo: 3 * DAY_MINUTES,
        });
        const autoReply = yield* deliver(accountId, {
          id: "t-ooo-auto",
          threadId: "t-ooo",
          from: MAYA,
          subject: "Automatic reply: Term sheet",
          text: "I am out of the office until Monday.",
          headers: { "auto-submitted": "auto-replied" },
          minutesAgo: 3 * DAY_MINUTES - 1,
        });
        yield* classify(accountId, autoReply);

        expect((yield* classificationOf(autoReply))[0]?.tab).toBe("updates");
        expect(yield* threadRow({ organizationId, userId }, "t-ooo")).toEqual({
          tab: "waiting",
          fromEmail: "maya@fund.example",
          messages: ["mmsg_t-ooo-sent", autoReply],
        });
      })
  );

  it.effect(
    "realtime mail older than a day is not auto-drafted, fresh mail is",
    () =>
      Effect.gen(function* () {
        scriptJev({
          "Term sheet": { needs_reply: 0.9 },
          Contract: { needs_reply: 0.9 },
        });
        const { accountId, organizationId, userId } =
          yield* seedAccount("draftage");
        yield* (yield* DraftStore).writeSettings(
          { userId, organizationId },
          { draftsEnabled: true, instructions: "" },
          new Date(0)
        );
        yield* deliver(accountId, {
          id: "t-age-intro",
          threadId: "t-age-intro",
          from: OWNER,
          to: MAYA,
          subject: "Intro",
          text: "Happy to help.",
          labelIds: ["SENT"],
          minutesAgo: 8 * DAY_MINUTES,
        });
        yield* (yield* ContactProjection).backfill(accountId);
        const old = yield* deliver(accountId, {
          id: "t-age-old",
          threadId: "t-age-old",
          from: MAYA,
          subject: "Contract",
          text: "Can you countersign?",
          minutesAgo: 6 * DAY_MINUTES,
        });
        const fresh = yield* deliver(accountId, {
          id: "t-age-new",
          threadId: "t-age-new",
          from: MAYA,
          subject: "Term sheet",
          text: "Can you sign by Friday?",
          minutesAgo: 30,
        });
        yield* drainQueues;
        yield* classify(accountId, old);
        yield* classify(accountId, fresh);

        const drafts = (yield* drainLane("realtime")).filter(
          (job) => job._tag === "Draft"
        );
        expect((yield* classificationOf(old)).map((row) => row.tab)).toEqual([
          "needs_reply",
        ]);
        expect(drafts.map((job) => job.messageId)).toEqual([fresh]);
      })
  );
});
