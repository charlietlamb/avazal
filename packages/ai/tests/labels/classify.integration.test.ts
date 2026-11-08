import { expect } from "bun:test";
import { BillingOff } from "@avazal/billing/ports/billing";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { mailAccount, mailEvent } from "@avazal/db/schema";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { AiStore, AiStoreLive } from "../../src/repositories/ai-store";
import { DraftStoreLive } from "../../src/repositories/drafts/draft-store";
import {
  LabelStore,
  LabelStoreLive,
} from "../../src/repositories/labels/label-store";
import {
  Classifier,
  ClassifierLive,
} from "../../src/services/classification/classify";
import { DraftTriggerLive } from "../../src/services/drafts/draft-trigger";
import {
  JEV_MEMORY_MODEL,
  makeJevMemory,
} from "../../src/services/jev/jev-memory";
import { TestAiQueue } from "../../src/services/queue/test-ai-queue";
import { classificationOf, deliver, eventsOf, seedAccount } from "../mail-seed";

const answers: Record<string, Record<string, number>> = {
  "Term sheet": { from_person: 0.875, needs_reply: 0.75 },
  "Lunch?": { from_person: 0.875, needs_reply: 0.25 },
};

const jev = makeJevMemory((request) => {
  const subject = (request.state as { email: { subject: string } }).email
    .subject;
  const scripted = answers[subject] ?? { from_person: 0.5, needs_reply: 0.5 };
  return Object.fromEntries(
    Object.keys(request.questions).map((key) => [key, scripted[key] ?? 0])
  );
});

const alias = (email: string, isPrimary: boolean) => ({
  email: email as never,
  displayName: "Olive Owner",
  isDefault: isPrimary,
  isPrimary,
  signature: null,
});

const OwnerAliases = Layer.succeed(
  SendAs,
  SendAs.of({
    aliases: () =>
      Effect.succeed([
        alias("owner@acme.test", true),
        alias("billing@acme.test", false),
      ]),
  })
);

const Harness = ClassifierLive.pipe(
  Layer.provideMerge(BillingOff),
  Layer.provideMerge(DraftTriggerLive),
  Layer.provideMerge(
    Layer.mergeAll(
      AiStoreLive,
      LabelStoreLive,
      DraftStoreLive,
      MailStoreLive,
      OwnerAliases,
      TestAiQueue,
      jev.layer
    )
  ),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const classify = (accountId: MailAccountId, messageId: string) =>
  Effect.flatMap(Classifier, (classifier) =>
    classifier.classify({
      _tag: "Classify",
      accountId,
      messageId: messageId as never,
    })
  );

const seededLabelIds = (accountId: MailAccountId) =>
  Effect.flatMap(LabelStore, (labels) =>
    Effect.map(labels.forAccount(accountId), (account) =>
      (account?.labels ?? []).map((label) => label.id)
    )
  );

const eventTypes = (accountId: MailAccountId) =>
  Effect.map(eventsOf(accountId), (rows) => rows.map((row) => row.type));

it.live(Harness)("Classifier", (it) => {
  it.effect("asks Jev, stores the row, and appends message.classified", () =>
    Effect.gen(function* () {
      jev.reset();
      const { accountId } = yield* seedAccount("person");
      const messageId = yield* deliver(accountId, {
        id: "p1",
        threadId: "t1",
        from: "Maya <maya@fund.example>",
        subject: "Term sheet",
        text: "Can you sign the term sheet by Friday?",
      });

      const result = yield* classify(accountId, messageId);

      expect(result).toBe("classified");
      expect(yield* classificationOf(messageId)).toEqual([
        {
          tab: "needs_reply",
          source: "jev",
          fromPerson: 0.875,
          needsReply: 0.75,
          model: JEV_MEMORY_MODEL,
        },
      ]);
      expect(yield* eventsOf(accountId)).toEqual([
        {
          seq: 1,
          type: "message.synced",
          payload: { _tag: "message.synced", accountId, messageId },
        },
        {
          seq: 2,
          type: "message.ready",
          payload: { _tag: "message.ready", accountId, messageId },
        },
        {
          seq: 3,
          type: "message.classified",
          payload: { _tag: "message.classified", accountId, messageId },
        },
      ]);
      const [call] = jev.calls();
      expect(Object.keys(call?.questions ?? {})).toEqual([
        "from_person",
        "needs_reply",
        ...(yield* seededLabelIds(accountId)),
      ]);
      expect(
        (call?.state as { email: { body_excerpt: string; owner_in: string } })
          .email
      ).toEqual(
        expect.objectContaining({
          body_excerpt: "Can you sign the term sheet by Friday?",
          owner_in: "to",
        })
      );
    })
  );

  it.effect(
    "mail to a send-as alias reaches Jev as addressed to the owner",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const { accountId } = yield* seedAccount("alias");
        const messageId = yield* deliver(accountId, {
          id: "al1",
          threadId: "alt1",
          from: "Maya <maya@fund.example>",
          to: "Billing <billing@acme.test>",
          subject: "Term sheet",
          text: "Can you sign the term sheet by Friday?",
        });

        yield* classify(accountId, messageId);

        expect(
          jev
            .calls()
            .map(
              (call) =>
                (call.state as { email: { owner_in: string } }).email.owner_in
            )
        ).toEqual(["to"]);
      })
  );

  it.effect("a person not asking for a reply lands in other", () =>
    Effect.gen(function* () {
      const { accountId } = yield* seedAccount("lunch");
      const messageId = yield* deliver(accountId, {
        id: "l1",
        threadId: "lt1",
        from: "Sam <sam@friend.example>",
        subject: "Lunch?",
        text: "Had a great time at lunch.",
      });

      yield* classify(accountId, messageId);

      expect((yield* classificationOf(messageId))[0]?.tab).toBe("other");
    })
  );

  it.effect("a header rule hit stores updates with no Jev call", () =>
    Effect.gen(function* () {
      jev.reset();
      const { accountId } = yield* seedAccount("rule");
      const messageId = yield* deliver(accountId, {
        id: "r1",
        threadId: "rt1",
        from: "Stripe <payouts@stripe.com>",
        subject: "Your payout is on the way",
        text: "A payout of $1,200 is on its way.",
        headers: { "list-unsubscribe": "<mailto:u@stripe.com>" },
      });

      yield* classify(accountId, messageId);

      expect(yield* classificationOf(messageId)).toEqual([
        {
          tab: "updates",
          source: "rule",
          fromPerson: null,
          needsReply: null,
          model: null,
        },
      ]);
      expect(jev.calls()).toEqual([]);
    })
  );

  it.effect(
    "a sender override skips the core questions and later clearing it asks them",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const store = yield* AiStore;
        const { accountId, organizationId } = yield* seedAccount("override");
        const messageId = yield* deliver(accountId, {
          id: "o1",
          threadId: "ot1",
          from: "Maya <MAYA@fund.example>",
          subject: "Term sheet",
          text: "Sign please.",
        });
        const writeOverride = (
          action: Parameters<typeof store.writeOverride>[0]["action"]
        ) =>
          store.writeOverride({
            organizationId,
            accountId,
            senderEmail: "maya@fund.example",
            action,
            now: new Date(0),
          });

        yield* writeOverride({ _tag: "SkipInbox" });
        yield* classify(accountId, messageId);
        const skipped = yield* classificationOf(messageId);
        const asksWhileSkipped = jev
          .calls()
          .map((call) => Object.keys(call.questions));
        yield* writeOverride({ _tag: "Move", tab: "other" });
        yield* classify(accountId, messageId);
        const moved = yield* classificationOf(messageId);
        yield* writeOverride(null);
        yield* classify(accountId, messageId);

        expect(skipped).toEqual([
          {
            tab: "updates",
            source: "override",
            fromPerson: null,
            needsReply: null,
            model: null,
          },
        ]);
        expect(asksWhileSkipped).toEqual([]);
        expect(moved[0]?.tab).toBe("other");
        expect(yield* classificationOf(messageId)).toEqual([
          {
            tab: "needs_reply",
            source: "jev",
            fromPerson: 0.875,
            needsReply: 0.75,
            model: JEV_MEMORY_MODEL,
          },
        ]);
        expect(jev.calls().length).toBe(2);
        expect(yield* eventTypes(accountId)).toEqual([
          "message.synced",
          "message.ready",
          "message.classified",
          "message.classified",
          "message.classified",
        ]);
      })
  );

  it.effect(
    "duplicate Classify jobs leave one row and one message.classified",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const { accountId } = yield* seedAccount("duplicate");
        const sequential = yield* deliver(accountId, {
          id: "d1",
          threadId: "dt1",
          from: "Maya <maya@fund.example>",
          subject: "Term sheet",
          text: "First copy.",
        });
        const concurrent = yield* deliver(accountId, {
          id: "d2",
          threadId: "dt2",
          from: "Maya <maya@fund.example>",
          subject: "Term sheet",
          text: "Second copy.",
        });

        const first = yield* classify(accountId, sequential);
        const second = yield* classify(accountId, sequential);
        const racing = yield* Effect.all(
          [classify(accountId, concurrent), classify(accountId, concurrent)],
          { concurrency: 2 }
        );
        const events = yield* eventsOf(accountId);
        const classifiedFor = (messageId: string) =>
          events.filter(
            (row) =>
              row.type === "message.classified" &&
              (row.payload as { messageId: string }).messageId === messageId
          ).length;

        expect([first, second]).toEqual(["classified", "unchanged"]);
        expect([...racing].sort()).toEqual(["classified", "unchanged"]);
        expect((yield* classificationOf(sequential)).length).toBe(1);
        expect((yield* classificationOf(concurrent)).length).toBe(1);
        expect(classifiedFor(sequential)).toBe(1);
        expect(classifiedFor(concurrent)).toBe(1);
      })
  );

  it.effect("retries a Jev 429 and then classifies", () =>
    Effect.gen(function* () {
      jev.reset();
      const { accountId } = yield* seedAccount("overloaded");
      const messageId = yield* deliver(accountId, {
        id: "j1",
        threadId: "jt1",
        from: "Maya <maya@fund.example>",
        subject: "Term sheet",
        text: "Sign please.",
      });
      jev.overloadNext(1);

      const result = yield* classify(accountId, messageId);

      expect(result).toBe("classified");
      expect(jev.statuses()).toEqual([429, 200]);
      expect((yield* classificationOf(messageId))[0]?.tab).toBe("needs_reply");
    })
  );

  it.effect(
    "after three failed model attempts it stores a fallback that leaves the sweep and a later answer replaces",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const store = yield* AiStore;
        const { accountId } = yield* seedAccount("giveup");
        const messageId = yield* deliver(accountId, {
          id: "g1",
          threadId: "gt1",
          from: "Maya <maya@fund.example>",
          subject: "Term sheet",
          text: "Sign please.",
        });
        const job = {
          _tag: "Classify" as const,
          accountId,
          messageId: messageId as never,
        };
        const attempt = (number: number) =>
          Effect.flatMap(Classifier, (classifier) =>
            classifier.classifyAttempt(job, number)
          );
        const unclassified = Effect.map(
          store.unclassifiedReady({
            since: new Date(0),
            syncedBefore: new Date(Date.now() + 60_000),
            limit: 10,
          }),
          (rows) =>
            rows
              .filter((row) => row.accountId === accountId)
              .map((row) => row.messageId)
        );

        jev.overloadNext(5);
        const firstError = yield* Effect.flip(attempt(1));
        const sweptBefore = yield* unclassified;
        jev.overloadNext(5);
        const third = yield* attempt(3);
        const fallback = yield* classificationOf(messageId);
        const sweptAfter = yield* unclassified;
        const later = yield* classify(accountId, messageId);

        expect(firstError._tag).toBe("JevError");
        expect(sweptBefore).toEqual([messageId]);
        expect(third).toBe("fallback");
        expect(fallback).toEqual([
          {
            tab: "other",
            source: "fallback",
            fromPerson: null,
            needsReply: null,
            model: null,
          },
        ]);
        expect(sweptAfter).toEqual([]);
        expect(later).toBe("classified");
        expect(yield* classificationOf(messageId)).toEqual([
          {
            tab: "needs_reply",
            source: "jev",
            fromPerson: 0.875,
            needsReply: 0.75,
            model: JEV_MEMORY_MODEL,
          },
        ]);
      })
  );

  it.effect(
    "skips the owner's own mail and does not ask needs_reply after the owner replied",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const { accountId } = yield* seedAccount("owner");
        const inbound = yield* deliver(accountId, {
          id: "w1",
          threadId: "wt1",
          from: "Maya <maya@fund.example>",
          subject: "Lunch?",
          text: "Lunch on Friday?",
          minutesAgo: 30,
        });
        const reply = yield* deliver(accountId, {
          id: "w2",
          threadId: "wt1",
          from: "Olive Owner <owner@acme.test>",
          to: "Maya <maya@fund.example>",
          subject: "Re: Lunch?",
          text: "Yes!",
          labelIds: ["SENT"],
          minutesAgo: 20,
        });

        const ownResult = yield* classify(accountId, reply);
        yield* classify(accountId, inbound);

        expect(ownResult).toBe("skipped");
        expect(yield* classificationOf(reply)).toEqual([]);
        expect(jev.calls().map((call) => Object.keys(call.questions))).toEqual([
          ["from_person", ...(yield* seededLabelIds(accountId))],
        ]);
        expect((yield* classificationOf(inbound))[0]?.needsReply).toBeNull();
      })
  );

  it.effect("the row and the event commit together or not at all", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { accountId, organizationId } = yield* seedAccount("atomic");
      const messageId = yield* deliver(accountId, {
        id: "a1",
        threadId: "at1",
        from: "Maya <maya@fund.example>",
        subject: "Term sheet",
        text: "Sign please.",
      });
      yield* Effect.promise(() =>
        db.insert(mailEvent).values({
          accountId,
          organizationId,
          seq: 3,
          type: "message.synced",
          payload: { _tag: "message.synced", accountId, messageId },
          createdAt: new Date(0),
        })
      );

      const failed = yield* Effect.exit(classify(accountId, messageId));
      const [state] = yield* Effect.promise(() =>
        db
          .select({ last: mailAccount.eventSeq })
          .from(mailAccount)
          .where(eq(mailAccount.id, accountId))
      );

      expect(failed._tag).toBe("Failure");
      expect(yield* classificationOf(messageId)).toEqual([]);
      expect(state?.last).toBe(2);
    })
  );
});
