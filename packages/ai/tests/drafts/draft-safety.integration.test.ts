import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { OutboxRepository } from "@avazal/mail/repositories/outbox/outbox";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { DraftId, type ReplyRequest } from "@avazal/schema/mail/ai";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { seedMember } from "@avazal/testing/fixtures";
import { Clock, Effect, Either, Layer, Option } from "effect";
import { ReplySender } from "../../src/services/compose/send-reply";
import {
  DraftTrigger,
  DraftTriggerLive,
} from "../../src/services/drafts/draft-trigger";
import { Drafts } from "../../src/services/drafts/drafts";
import { Inbox } from "../../src/services/inbox";
import { deliver, eventsOf } from "../mail-seed";
import { drainAiJobs } from "../pipeline/ai-jobs";
import {
  deliverScheduled,
  model,
  pipelineHarness,
  READY_DRAFT,
} from "../pipeline/pipeline-harness";
import {
  classifyAndDraft,
  classifyMessage,
  deliverReply,
  draftOf,
  runDraftJobs,
  type SeededThread,
  seedKnownThread,
  suggestedRecipientsOf,
} from "./draft-seed";

const OWNER = "Olive Owner <owner@example.com>";

const fresh = Effect.gen(function* () {
  model.reset();
  yield* drainAiJobs;
});

const readyThread = (slug: string) =>
  Effect.gen(function* () {
    yield* fresh;
    const seeded = yield* seedKnownThread(slug);
    yield* classifyAndDraft(seeded.accountId, `mmsg_${slug}-m1`);
    const draft = yield* draftOf(seeded);
    return {
      seeded,
      draftId: draft?.id ?? DraftId.make("mdrf_missing"),
      recipients: yield* suggestedRecipientsOf(seeded),
    };
  });

const filledReply = (
  draftId: DraftId,
  recipients: ReplyRequest["recipients"]
): ReplyRequest => ({
  draftId,
  recipients,
  body: "Yes, I can sign it by Friday. I will send it back at noon.",
  gapValues: { "1": "noon" },
});

const outcome = <E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<void, E, R>
) =>
  Effect.map(Effect.either(effect), (result) =>
    Either.isRight(result) ? "sent" : result.left._tag
  );

const sentOn = (seeded: SeededThread) =>
  Effect.map(
    deliverScheduled(seeded.session).pipe(
      Effect.zipRight(Effect.flatMap(GmailFake, (fake) => fake.sent()))
    ),
    (sent) =>
      sent.filter(
        (message) => message.threadId === seeded.threadId.replace("mthr_", "")
      ).length
  );

const sentWithoutSettling = (outboxId: OutboxId) =>
  Effect.gen(function* () {
    const repository = yield* OutboxRepository;
    const now = new Date(yield* Clock.currentTimeMillis);
    const claimed = Option.getOrThrow(
      yield* repository.claim(outboxId, now, now)
    );
    return yield* repository.finish(
      { id: outboxId, accountId: claimed.accountId, claimedAt: now },
      { providerMessageId: "gm-crashed", providerThreadId: "gm-thread" },
      now
    );
  });

const draftEventTypes = (seeded: SeededThread) =>
  Effect.map(eventsOf(seeded.accountId), (rows) =>
    rows.map((row) => row.type).filter((type) => type.startsWith("draft."))
  );

const ownerRepliedInGmail = (seeded: SeededThread, id: string) =>
  deliver(seeded.accountId, {
    id,
    threadId: seeded.threadId.replace("mthr_", ""),
    from: OWNER,
    to: "Maya Chen <maya@fund.example>",
    labelIds: ["SENT"],
    subject: "Re: Term sheet",
    text: "Signed and sent from my phone.",
    minutesAgo: 1,
  });

const memberOf = (seeded: SeededThread, slug: string) =>
  Effect.map(
    seedMember(seeded.session.organizationId, slug),
    (member): Session => member
  );

it.live(pipelineHarness(ReadyMessagesNoop), 90_000)("Draft safety", (it) => {
  it.effect(
    "two concurrent sends of one draft send one email, reject the other with a conflict, and show the queued send on the draft",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } = yield* readyThread("double");
        const sender = yield* ReplySender;
        const send = sender.reply(
          seeded.session,
          seeded.threadId,
          filledReply(draftId, recipients)
        );

        const concurrent = yield* Effect.all([outcome(send), outcome(send)], {
          concurrency: 2,
        });
        const again = yield* outcome(send);
        const sendingOf = Effect.map(
          (yield* Inbox).thread(seeded.session, seeded.threadId),
          (detail) => detail?.draft?.sending?.status
        );
        const whileQueued = yield* sendingOf;

        expect([...concurrent].sort()).toEqual(["DraftConflict", "sent"]);
        expect(again).toBe("DraftConflict");
        expect(whileQueued).toBe("scheduled");
        expect(yield* sentOn(seeded)).toBe(1);
        expect(yield* sendingOf).toBe(undefined);
        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Sent",
          edited: false,
        });
      })
  );

  it.effect(
    "a failed Gmail send keeps the draft claimed while the outbox retries it, then sends once",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } =
          yield* readyThread("retry-send");
        const sender = yield* ReplySender;
        const send = sender.reply(
          seeded.session,
          seeded.threadId,
          filledReply(draftId, recipients)
        );

        yield* (yield* GmailFake).failNext("/messages/send", 503);
        const first = yield* outcome(send);
        yield* deliverScheduled(seeded.session);
        const whileRetrying = yield* outcome(send);
        const afterFailure = (yield* draftOf(seeded))?.status._tag;
        yield* Effect.sleep("100 millis");

        expect([first, whileRetrying, afterFailure]).toEqual([
          "sent",
          "DraftConflict",
          "Ready",
        ]);
        expect(yield* sentOn(seeded)).toBe(1);
        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Sent",
          edited: false,
        });
      })
  );

  it.effect(
    "a crash after the sent write and before settle is repaired by the sweep as Sent { edited: true }",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } =
          yield* readyThread("settle-crash");
        const receipt = yield* (yield* ReplySender).reply(
          seeded.session,
          seeded.threadId,
          {
            draftId,
            recipients,
            body: "Signed already.",
            gapValues: { "1": "noon" },
          }
        );
        const written = yield* sentWithoutSettling(receipt.outboxId);
        const beforeSweep = (yield* draftOf(seeded))?.status._tag;
        yield* Effect.sleep("300 millis");
        yield* (yield* Outbox).sweep();

        expect(Option.map(written, ({ status }) => status)).toEqual(
          Option.some("sent")
        );
        expect(beforeSweep).toBe("Ready");
        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Sent",
          edited: true,
        });
      })
  );

  it.effect("rejects a send for a draft id that is not the thread's", () =>
    Effect.gen(function* () {
      const { seeded, recipients } = yield* readyThread("wrong-id");

      const result = yield* outcome(
        (yield* ReplySender).reply(
          seeded.session,
          seeded.threadId,
          filledReply(DraftId.make("mdrf_other"), recipients)
        )
      );

      expect(result).toBe("ReplyThreadNotFound");
      expect(yield* sentOn(seeded)).toBe(0);
    })
  );

  it.effect(
    "another member of the organization cannot send, edit, keep, discard, request, or override on the owner's mailbox",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } = yield* readyThread("tenant");
        const intruder = yield* memberOf(seeded, "tenant-b");
        const drafts = yield* Drafts;

        const results = {
          send: yield* outcome(
            (yield* ReplySender).reply(
              intruder,
              seeded.threadId,
              filledReply(draftId, recipients)
            )
          ),
          edit: yield* outcome(
            drafts.edit(intruder, draftId, { body: "Hijacked." })
          ),
          keep: yield* outcome(drafts.keep(intruder, draftId)),
          discard: yield* outcome(drafts.discard(intruder, draftId)),
          request: yield* (yield* DraftTrigger).request(
            intruder,
            seeded.threadId
          ),
          override: yield* (yield* Inbox).setSenderOverride(
            intruder,
            "maya@fund.example",
            { accountId: seeded.accountId, override: { _tag: "SkipInbox" } }
          ),
        };
        const draft = yield* draftOf(seeded);

        expect(results).toEqual({
          send: "ReplyThreadNotFound",
          edit: "DraftNotFound",
          keep: "DraftNotFound",
          discard: "DraftNotFound",
          request: false,
          override: false,
        });
        expect(yield* sentOn(seeded)).toBe(0);
        expect(draft?.status).toEqual({ _tag: "Ready", draft: READY_DRAFT });
        expect(draft?.editedBody).toBe(null);
        expect(yield* drainAiJobs).toEqual([]);
      })
  );

  it.effect(
    "a Stale draft is refused with a conflict until Keep, and each status change appends draft.changed",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } =
          yield* readyThread("stale-send");
        const drafts = yield* Drafts;
        const sender = yield* ReplySender;
        yield* drafts.edit(seeded.session, draftId, { body: "My own words." });
        const newer = yield* deliverReply(seeded, "stale-send-m2", "And?");
        yield* classifyAndDraft(seeded.accountId, newer);

        const whileStale = yield* outcome(
          sender.reply(seeded.session, seeded.threadId, {
            draftId,
            recipients,
            body: "My own words.",
            gapValues: {},
          })
        );
        yield* drafts.keep(seeded.session, draftId);
        const afterKeep = yield* outcome(
          sender.reply(seeded.session, seeded.threadId, {
            draftId,
            recipients,
            body: "My own words.",
            gapValues: {},
          })
        );

        expect([whileStale, afterKeep]).toEqual(["DraftConflict", "sent"]);
        expect(yield* sentOn(seeded)).toBe(1);
        expect(yield* draftEventTypes(seeded)).toEqual([
          "draft.ready",
          "draft.changed",
          "draft.changed",
          "draft.changed",
        ]);
      })
  );

  it.effect(
    "Regenerate is not dropped when an edit is saved after the request",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId } = yield* readyThread("regen-edit");
        yield* (yield* DraftTrigger).request(seeded.session, seeded.threadId);
        yield* Effect.sleep("5 millis");
        yield* (yield* Drafts).edit(seeded.session, draftId, {
          body: "Typed late.",
        });
        model.script({
          _tag: "Object",
          value: { body: "A fresh take.", gaps: [] },
        });

        const jobs = yield* drainAiJobs;
        const results = yield* runDraftJobs(jobs);
        const duplicate = yield* runDraftJobs(jobs);
        const draft = yield* draftOf(seeded);

        expect(results).toEqual(["ready"]);
        expect(duplicate).toEqual(["unchanged"]);
        expect(draft?.status).toEqual({
          _tag: "Ready",
          draft: { body: "A fresh take.", gaps: [] },
        });
        expect(draft?.editedBody).toBe(null);
      })
  );

  it.effect(
    "an owner reply sent from Gmail supersedes the open draft and refuses its send",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } =
          yield* readyThread("owner-gmail");
        const ownerMessage = yield* ownerRepliedInGmail(
          seeded,
          "owner-gmail-m2"
        );

        const result = yield* classifyMessage(seeded.accountId, ownerMessage);
        const detail = yield* (yield* Inbox).thread(
          seeded.session,
          seeded.threadId
        );
        const send = yield* outcome(
          (yield* ReplySender).reply(
            seeded.session,
            seeded.threadId,
            filledReply(draftId, recipients)
          )
        );

        expect(result).toBe("skipped");
        expect(detail?.draft?.status).toEqual({ _tag: "Superseded" });
        expect(detail?.thread.draft).toBe(undefined);
        expect(send).toBe("DraftConflict");
        expect(yield* sentOn(seeded)).toBe(0);
        expect(yield* draftEventTypes(seeded)).toEqual([
          "draft.ready",
          "draft.changed",
        ]);
      })
  );

  it.effect(
    "refuses to send a draft once an owner reply newer than it has synced, even before classification",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId, recipients } =
          yield* readyThread("owner-race");
        yield* ownerRepliedInGmail(seeded, "owner-race-m2");

        const send = yield* outcome(
          (yield* ReplySender).reply(
            seeded.session,
            seeded.threadId,
            filledReply(draftId, recipients)
          )
        );

        expect(send).toBe("DraftConflict");
        expect(yield* sentOn(seeded)).toBe(0);
      })
  );

  it.effect(
    "a failed regeneration keeps the edited draft and records the failure",
    () =>
      Effect.gen(function* () {
        const { seeded, draftId } = yield* readyThread("regen-fail");
        yield* (yield* Drafts).edit(seeded.session, draftId, {
          body: "My own words.",
        });
        yield* (yield* DraftTrigger).request(seeded.session, seeded.threadId);
        const invented = {
          _tag: "Object" as const,
          value: { body: "Signed at 11:45.", gaps: [] },
        };
        model.script(invented, invented);

        const results = yield* runDraftJobs(yield* drainAiJobs);
        const detail = yield* (yield* Inbox).thread(
          seeded.session,
          seeded.threadId
        );

        expect(results).toEqual(["failed"]);
        expect(detail?.draft?.status).toEqual({
          _tag: "Ready",
          draft: READY_DRAFT,
        });
        expect(detail?.draft?.editedBody).toBe("My own words.");
        expect(detail?.draft?.regenerationFailedAt).toBeInstanceOf(Date);
        expect(detail?.thread.draft?.status).toBe("Ready");
      })
  );
});

const failures = { afterClassified: 0 };

const FlakyTrigger = Layer.effect(
  DraftTrigger,
  Effect.map(DraftTrigger, (live) =>
    DraftTrigger.of({
      ...live,
      afterClassified: (accountId, threadId, messageId, lane) => {
        if (failures.afterClassified > 0) {
          failures.afterClassified -= 1;
          return Effect.fail(new Transient({ reason: "queue unavailable" }));
        }
        return live.afterClassified(accountId, threadId, messageId, lane);
      },
    })
  )
).pipe(Layer.provide(DraftTriggerLive));

it.live(pipelineHarness(ReadyMessagesNoop, FlakyTrigger), 90_000)(
  "Draft trigger after a failed classify job",
  (it) => {
    it.effect(
      "a retried Classify job still triggers the draft when the first attempt failed after storing the classification",
      () =>
        Effect.gen(function* () {
          yield* fresh;
          const seeded = yield* seedKnownThread("retried");
          failures.afterClassified = 1;

          const first = yield* outcome(
            Effect.asVoid(classifyMessage(seeded.accountId, "mmsg_retried-m1"))
          );
          const jobsAfterFailure = yield* drainAiJobs;
          const retried = yield* classifyMessage(
            seeded.accountId,
            "mmsg_retried-m1"
          );
          const jobsAfterRetry = yield* drainAiJobs;

          expect(first).toBe("Transient");
          expect(jobsAfterFailure).toEqual([]);
          expect(retried).toBe("unchanged");
          expect(jobsAfterRetry.map((job) => job._tag)).toEqual(["Draft"]);
        })
    );
  }
);
