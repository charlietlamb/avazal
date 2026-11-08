import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { smartLabelOverride } from "@avazal/db/schema";
import { JobQueue, JobQueueError } from "@avazal/jobs";
import {
  Probability,
  SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail/ai";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Runtime } from "effect";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { createLabel } from "../../src/repositories/labels/label-rows";
import { SmartLabelOverrides } from "../../src/repositories/sealing/sealed-tables";
import {
  SmartLabels,
  SmartLabelsLive,
} from "../../src/services/classification/smart-labels";
import { Inbox } from "../../src/services/inbox";
import { AiQueue } from "../../src/services/queue/ai-queue";
import { classificationOf, deliver, seedAccount } from "../mail-seed";
import { drainAiJobs } from "../pipeline/ai-jobs";
import {
  askedNames,
  assignmentsOf,
  classify,
  jev,
  LabelHarness,
  scriptJev,
} from "./label-harness";

const hiring: SmartLabelInput = {
  name: "Hiring",
  description: "Candidates, recruiters, and interview scheduling.",
  color: "teal",
};

const DAY_MINUTES = 24 * 60;

const owner = (seeded: {
  organizationId: string;
  userId: string;
}): Session => ({
  organizationId: seeded.organizationId,
  userId: seeded.userId,
});

const labelsOf = (session: Session) =>
  Effect.flatMap(SmartLabels, (labels) => labels.list(session));

const idOf = (session: Session, name: string) =>
  Effect.map(
    labelsOf(session),
    (labels) =>
      labels.find((label) => label.name === name)?.id ??
      SmartLabelId.make("slbl_missing")
  );

it.live(LabelHarness, 60_000)("SmartLabels", (it) => {
  it.effect(
    "seeds Investors, Customers, and Intros once, even concurrently, and never again after deletion",
    () =>
      Effect.gen(function* () {
        const smartLabels = yield* SmartLabels;
        const session = owner(yield* seedAccount("seeding"));

        const concurrent = yield* Effect.all(
          [labelsOf(session), labelsOf(session), labelsOf(session)],
          { concurrency: 3 }
        );
        for (const label of concurrent[0]) {
          yield* smartLabels.remove(session, label.id);
        }

        expect(
          concurrent.map((labels) =>
            labels.map(({ name, color }) => `${name}:${color}`)
          )
        ).toEqual([
          ["Investors:violet", "Customers:green", "Intros:blue"],
          ["Investors:violet", "Customers:green", "Intros:blue"],
          ["Investors:violet", "Customers:green", "Intros:blue"],
        ]);
        expect(yield* labelsOf(session)).toEqual([]);
      })
  );

  it.effect("keeps a created label when its backfill cannot be queued", () =>
    Effect.gen(function* () {
      const session = owner(yield* seedAccount("queue-down"));
      const queueDown = new JobQueueError({
        reason: "queue down",
        cause: null,
      });
      const down = JobQueue.of({
        consume: () => Effect.void,
        send: () => Effect.fail(queueDown),
        sendBatch: () => Effect.fail(queueDown),
      });
      const withQueueDown = SmartLabelsLive.pipe(
        Layer.provide(
          Layer.succeed(AiQueue, { realtime: down, backfill: down })
        )
      );

      const created = yield* Effect.flatMap(SmartLabels, (labels) =>
        labels.create(session, hiring)
      ).pipe(Effect.provide(withQueueDown));

      expect(created.name).toBe("Hiring");
      expect((yield* labelsOf(session)).map((label) => label.id)).toContain(
        created.id
      );
    })
  );

  it.effect("allows ten labels and rejects duplicate names in any case", () =>
    Effect.gen(function* () {
      const smartLabels = yield* SmartLabels;
      const session = owner(yield* seedAccount("limits"));
      const attempt = (input: SmartLabelInput) =>
        smartLabels.create(session, input).pipe(
          Effect.map((label) => label.name),
          Effect.catchAll((error) => Effect.succeed(error._tag))
        );

      const duplicate = yield* attempt({ ...hiring, name: "investors" });
      const created = yield* Effect.forEach(
        ["A", "B", "C", "D", "E", "F", "G", "H"],
        (name) => attempt({ ...hiring, name: `Label ${name}` })
      );
      const renamed = yield* smartLabels
        .update(session, yield* idOf(session, "Label A"), {
          ...hiring,
          name: "CUSTOMERS",
        })
        .pipe(Effect.flip);
      const missing = yield* smartLabels
        .update(session, "slbl_missing" as never, hiring)
        .pipe(Effect.flip);

      expect(duplicate).toBe("LabelNameTaken");
      expect(created).toEqual([
        "Label A",
        "Label B",
        "Label C",
        "Label D",
        "Label E",
        "Label F",
        "Label G",
        "LabelLimitReached",
      ]);
      expect((yield* labelsOf(session)).length).toBe(10);
      expect(renamed._tag).toBe("LabelNameTaken");
      expect(missing._tag).toBe("LabelNotFound");
    })
  );

  it.effect(
    "previews the user's inbound mail with one Jev call per message asking only that label",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const smartLabels = yield* SmartLabels;
        const seeded = yield* seedAccount("preview");
        const session = owner(seeded);
        scriptJev({
          "Interview Tuesday?": { Hiring: 0.92 },
          "Referral: backend engineer": { Hiring: 0.81 },
          "Lunch?": { Hiring: 0.2 },
        });
        for (const [id, subject, minutesAgo] of [
          ["pv1", "Lunch?", 30],
          ["pv2", "Referral: backend engineer", 20],
          ["pv3", "Interview Tuesday?", 10],
        ] as const) {
          yield* deliver(seeded.accountId, {
            id,
            threadId: `t-${id}`,
            from: "Maya <maya@fund.example>",
            subject,
            text: "Body",
            minutesAgo,
          });
        }
        yield* deliver(seeded.accountId, {
          id: "pv4",
          threadId: "t-pv4",
          from: "Jobs <jobs@board.example>",
          subject: "10 new roles for you",
          text: "Unsubscribe anytime",
          headers: { "list-unsubscribe": "<mailto:u@board.example>" },
        });
        yield* deliver(seeded.accountId, {
          id: "pv5",
          threadId: "t-pv1",
          from: "Olive Owner <owner@acme.test>",
          subject: "Re: Lunch?",
          text: "Sure",
          labelIds: ["SENT"],
          minutesAgo: 5,
        });

        const preview = yield* smartLabels.preview(session, hiring);

        expect(preview).toEqual({
          scanned: 4,
          matches: [
            {
              messageId: "mmsg_pv3",
              threadId: "mthr_t-pv3",
              subject: "Interview Tuesday?",
              from: "Maya",
              probability: Probability.make(0.92),
            },
            {
              messageId: "mmsg_pv2",
              threadId: "mthr_t-pv2",
              subject: "Referral: backend engineer",
              from: "Maya",
              probability: Probability.make(0.81),
            },
          ],
        });
        expect(askedNames()).toEqual([["Hiring"], ["Hiring"], ["Hiring"]]);
        expect(yield* labelsOf(session)).toHaveLength(3);
      })
  );

  it.effect(
    "creating a label or changing its wording enqueues Classify labelsOnly for the last 14 days",
    () =>
      Effect.gen(function* () {
        const smartLabels = yield* SmartLabels;
        const seeded = yield* seedAccount("backfill");
        const session = owner(seeded);
        yield* drainAiJobs;
        const recent = yield* deliver(seeded.accountId, {
          id: "bf1",
          threadId: "t-bf1",
          from: "Maya <maya@fund.example>",
          subject: "Recent",
          text: "Hi",
          minutesAgo: 3 * DAY_MINUTES,
        });
        const unhydrated = yield* deliver(seeded.accountId, {
          id: "bf2",
          threadId: "t-bf2",
          from: "Sam <sam@friend.example>",
          subject: "Backfilled without a body",
          text: "Hi",
          minutesAgo: 13 * DAY_MINUTES,
          bodyFetched: false,
        });
        yield* deliver(seeded.accountId, {
          id: "bf3",
          threadId: "t-bf3",
          from: "Maya <maya@fund.example>",
          subject: "Old",
          text: "Hi",
          minutesAgo: 15 * DAY_MINUTES,
        });
        yield* deliver(seeded.accountId, {
          id: "bf4",
          threadId: "t-bf1",
          from: "Olive Owner <owner@acme.test>",
          subject: "Re: Recent",
          text: "Yes",
          labelIds: ["SENT"],
          minutesAgo: DAY_MINUTES,
        });
        const expected = [
          {
            _tag: "Classify" as const,
            accountId: seeded.accountId,
            messageId: recent,
            labelsOnly: true,
          },
          {
            _tag: "Classify" as const,
            accountId: seeded.accountId,
            messageId: unhydrated,
            labelsOnly: true,
          },
        ];
        const sorted = <A extends { messageId: string }>(jobs: readonly A[]) =>
          [...jobs].sort((a, b) => a.messageId.localeCompare(b.messageId));

        const label = yield* smartLabels.create(session, hiring);
        const afterCreate = yield* drainAiJobs;
        yield* smartLabels.update(session, label.id, {
          ...hiring,
          color: "red",
        });
        const afterColor = yield* drainAiJobs;
        yield* smartLabels.update(session, label.id, {
          ...hiring,
          description: "Candidates and recruiters only.",
        });
        const afterDescription = yield* drainAiJobs;

        expect(sorted(afterCreate)).toEqual(expected);
        expect(afterColor).toEqual([]);
        expect(sorted(afterDescription)).toEqual(expected);
      })
  );

  it.effect(
    "merges label questions into the one Jev request and stores labels at 0.7 or above",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const seeded = yield* seedAccount("merged");
        const session = owner(seeded);
        scriptJev({
          "Q3 update": { needs_reply: 0.2, Investors: 0.88, Customers: 0.69 },
        });
        const messageId = yield* deliver(seeded.accountId, {
          id: "mg1",
          threadId: "t-mg1",
          from: "Ines <ines@fund.example>",
          subject: "Q3 update",
          text: "Here is how the fund is doing.",
        });

        yield* classify(seeded.accountId, messageId);

        expect(askedNames()).toEqual([
          ["from_person", "needs_reply", "Investors", "Customers", "Intros"],
        ]);
        expect(yield* assignmentsOf(messageId)).toEqual([
          {
            labelId: yield* idOf(session, "Investors"),
            probability: 0.88,
          },
        ]);
      })
  );

  it.effect(
    "a thread toggle writes always or never for the sender, which beats Jev and updates assignments at once",
    () =>
      Effect.gen(function* () {
        const smartLabels = yield* SmartLabels;
        const db = yield* Database;
        const seeded = yield* seedAccount("precedence");
        const session = owner(seeded);
        const investors = yield* idOf(session, "Investors");
        scriptJev({
          "Coffee next week": { Investors: 0.1 },
          "Our fund newsletter": { Investors: 0.95 },
        });
        const fromAngel = yield* deliver(seeded.accountId, {
          id: "pr1",
          threadId: "t-pr1",
          from: "Angel <angel@example.com>",
          subject: "Coffee next week",
          text: "Free Tuesday?",
        });
        const fromFund = yield* deliver(seeded.accountId, {
          id: "pr2",
          threadId: "t-pr2",
          from: "Fund <news@fund.example>",
          subject: "Our fund newsletter",
          text: "Portfolio news.",
        });
        yield* classify(seeded.accountId, fromFund);
        const fundBefore = yield* assignmentsOf(fromFund);

        yield* smartLabels.applyToThread(
          session,
          "mthr_t-pr1",
          investors,
          true
        );
        yield* smartLabels.applyToThread(
          session,
          "mthr_t-pr2",
          investors,
          false
        );
        const angelAtOnce = yield* assignmentsOf(fromAngel);
        const fundAtOnce = yield* assignmentsOf(fromFund);
        jev.reset();
        yield* classify(seeded.accountId, fromAngel);
        const later = yield* deliver(seeded.accountId, {
          id: "pr3",
          threadId: "t-pr3",
          from: "Fund <news@fund.example>",
          subject: "Our fund newsletter",
          text: "More portfolio news.",
        });
        yield* classify(seeded.accountId, later);
        const missingThread = yield* smartLabels
          .applyToThread(session, "mthr_missing", investors, true)
          .pipe(Effect.flip);
        const overrides = yield* Effect.promise(() =>
          db
            .select()
            .from(smartLabelOverride)
            .where(eq(smartLabelOverride.labelId, investors))
        ).pipe(
          Effect.flatMap((rows) =>
            Effect.flatMap(SealedTables, (sealed) =>
              sealed.open(SmartLabelOverrides, rows)
            )
          ),
          Effect.map((rows) =>
            rows
              .map(({ senderEmail, mode }) => ({ senderEmail, mode }))
              .toSorted((a, b) => a.senderEmail.localeCompare(b.senderEmail))
          )
        );

        expect(fundBefore).toEqual([{ labelId: investors, probability: 0.95 }]);
        expect(angelAtOnce).toEqual([{ labelId: investors, probability: 1 }]);
        expect(fundAtOnce).toEqual([]);
        expect(yield* assignmentsOf(fromAngel)).toEqual([
          { labelId: investors, probability: 1 },
        ]);
        expect(yield* assignmentsOf(later)).toEqual([]);
        expect(askedNames()).toEqual([
          ["from_person", "needs_reply", "Customers", "Intros"],
          ["from_person", "needs_reply", "Customers", "Intros"],
        ]);
        expect(overrides).toEqual([
          { senderEmail: "angel@example.com", mode: "always" },
          { senderEmail: "news@fund.example", mode: "never" },
        ]);
        expect(missingThread._tag).toBe("ThreadNotFound");
      })
  );

  it.effect(
    "labelsOnly asks only label questions and keeps the stored tab",
    () =>
      Effect.gen(function* () {
        const seeded = yield* seedAccount("relabel");
        const session = owner(seeded);
        scriptJev({ Renewal: { needs_reply: 0.9, Customers: 0.3 } });
        const messageId = yield* deliver(seeded.accountId, {
          id: "rl1",
          threadId: "t-rl1",
          from: "Kai <kai@customer.example>",
          subject: "Renewal",
          text: "Can we add five seats?",
        });
        yield* classify(seeded.accountId, messageId);
        const before = yield* assignmentsOf(messageId);
        jev.reset();
        scriptJev({ Renewal: { needs_reply: 0.1, Customers: 0.93 } });

        const result = yield* classify(seeded.accountId, messageId, true);
        const again = yield* classify(seeded.accountId, messageId, true);

        expect(before).toEqual([]);
        expect([result, again]).toEqual(["classified", "unchanged"]);
        expect(askedNames()).toEqual([
          ["Investors", "Customers", "Intros"],
          ["Investors", "Customers", "Intros"],
        ]);
        expect((yield* classificationOf(messageId))[0]?.tab).toBe(
          "needs_reply"
        );
        expect(yield* assignmentsOf(messageId)).toEqual([
          {
            labelId: yield* idOf(session, "Customers"),
            probability: 0.93,
          },
        ]);
      })
  );

  it.effect("a header rule hit skips Jev and keeps only always labels", () =>
    Effect.gen(function* () {
      jev.reset();
      const smartLabels = yield* SmartLabels;
      const seeded = yield* seedAccount("rulehit");
      const session = owner(seeded);
      const customers = yield* idOf(session, "Customers");
      const receipt = {
        from: "Stripe <receipts@stripe.com>",
        subject: "Your receipt",
        text: "Paid.",
        headers: { "list-unsubscribe": "<mailto:u@stripe.com>" },
      };
      const first = yield* deliver(seeded.accountId, {
        ...receipt,
        id: "rh1",
        threadId: "t-rh1",
      });
      yield* classify(seeded.accountId, first);
      const unlabelled = yield* assignmentsOf(first);
      yield* smartLabels.applyToThread(session, "mthr_t-rh1", customers, true);
      const second = yield* deliver(seeded.accountId, {
        ...receipt,
        id: "rh2",
        threadId: "t-rh2",
      });
      yield* classify(seeded.accountId, second);

      expect(unlabelled).toEqual([]);
      expect(jev.calls()).toEqual([]);
      expect(yield* assignmentsOf(second)).toEqual([
        { labelId: customers, probability: 1 },
      ]);
    })
  );

  it.effect("deleting a label removes its assignments and overrides", () =>
    Effect.gen(function* () {
      const smartLabels = yield* SmartLabels;
      const db = yield* Database;
      const seeded = yield* seedAccount("cascade");
      const session = owner(seeded);
      const intros = yield* idOf(session, "Intros");
      const messageId = yield* deliver(seeded.accountId, {
        id: "cs1",
        threadId: "t-cs1",
        from: "Meera <meera@angel.example>",
        subject: "Intro: Marcus",
        text: "Meet Marcus.",
      });
      yield* smartLabels.applyToThread(session, "mthr_t-cs1", intros, true);
      const before = yield* assignmentsOf(messageId);

      yield* smartLabels.remove(session, intros);
      const again = yield* smartLabels
        .remove(session, intros)
        .pipe(Effect.flip);
      const overrides = yield* Effect.promise(() =>
        db
          .select({ labelId: smartLabelOverride.labelId })
          .from(smartLabelOverride)
          .where(eq(smartLabelOverride.labelId, intros))
      );

      expect(before).toEqual([{ labelId: intros, probability: 1 }]);
      expect(yield* assignmentsOf(messageId)).toEqual([]);
      expect(overrides).toEqual([]);
      expect(again._tag).toBe("LabelNotFound");
    })
  );

  it.effect(
    "thread rows carry their messages' labels, a label view spans tabs, and the sidebar counts them",
    () =>
      Effect.gen(function* () {
        const inbox = yield* Inbox;
        const seeded = yield* seedAccount("views");
        const session = owner(seeded);
        const investors = yield* idOf(session, "Investors");
        const customers = yield* idOf(session, "Customers");
        scriptJev({
          "Board deck": { needs_reply: 0.9, Investors: 0.9 },
          "Fund news": { needs_reply: 0.1, Investors: 0.8, Customers: 0.75 },
          "Seat count": { needs_reply: 0.9, Customers: 0.9 },
        });
        for (const [id, subject, minutesAgo] of [
          ["vw1", "Board deck", 30],
          ["vw2", "Fund news", 20],
          ["vw3", "Seat count", 10],
        ] as const) {
          yield* classify(
            seeded.accountId,
            yield* deliver(seeded.accountId, {
              id,
              threadId: `t-${id}`,
              from: `${subject} <${id}@example.com>`,
              subject,
              text: "Body",
              minutesAgo,
            })
          );
        }

        const needsReply = yield* inbox.page(session, {
          tab: "needs_reply",
          label: undefined,
          folder: undefined,
          limit: 10,
        });
        const investorView = yield* inbox.page(session, {
          tab: "needs_reply",
          label: investors,
          folder: undefined,
          limit: 10,
        });
        const rows = (page: typeof needsReply) =>
          page.threads.map(
            (row) => `${row.subject}:${row.tab}:${row.labels.length}`
          );

        expect(rows(needsReply)).toEqual([
          "Seat count:needs_reply:1",
          "Board deck:needs_reply:1",
        ]);
        expect(rows(investorView)).toEqual([
          "Fund news:other:2",
          "Board deck:needs_reply:1",
        ]);
        expect(investorView.threads[0]?.labels).toEqual(
          [investors, customers].sort()
        );
        expect(needsReply.labelCounts).toEqual({
          [investors]: 2,
          [customers]: 2,
          [yield* idOf(session, "Intros")]: 0,
        });
        expect(needsReply.labels.map((label) => label.name)).toEqual([
          "Investors",
          "Customers",
          "Intros",
        ]);
        expect(needsReply.counts).toEqual({
          needs_reply: 2,
          waiting: 0,
          updates: 0,
          other: 1,
        });
      })
  );

  it.effect(
    "clearing a thread toggle drops the sender override, shows on the thread, and re-asks labels for that sender",
    () =>
      Effect.gen(function* () {
        const smartLabels = yield* SmartLabels;
        const inbox = yield* Inbox;
        const seeded = yield* seedAccount("clearing");
        const session = owner(seeded);
        const customers = yield* idOf(session, "Customers");
        yield* drainAiJobs;
        const first = yield* deliver(seeded.accountId, {
          id: "cl1",
          threadId: "t-cl1",
          from: "Kai <kai@customer.example>",
          subject: "Seats",
          text: "Five more seats?",
          minutesAgo: 20,
        });
        const second = yield* deliver(seeded.accountId, {
          id: "cl2",
          threadId: "t-cl2",
          from: "Kai <kai@customer.example>",
          subject: "Invoice",
          text: "Where is it?",
          minutesAgo: 10,
        });

        yield* smartLabels.applyToThread(
          session,
          "mthr_t-cl1",
          customers,
          true
        );
        const forced = yield* inbox.thread(owner(seeded), "mthr_t-cl1");
        yield* smartLabels.applyToThread(
          session,
          "mthr_t-cl1",
          customers,
          null
        );
        const cleared = yield* inbox.thread(owner(seeded), "mthr_t-cl1");
        const jobs = yield* drainAiJobs;

        expect(forced?.sender.labelOverrides).toEqual([
          { labelId: customers, mode: "always" },
        ]);
        expect(cleared?.sender.labelOverrides).toEqual([]);
        expect(
          [...jobs].sort((a, b) => a.messageId.localeCompare(b.messageId))
        ).toEqual([
          {
            _tag: "Classify",
            accountId: seeded.accountId,
            messageId: first,
            labelsOnly: true,
          },
          {
            _tag: "Classify",
            accountId: seeded.accountId,
            messageId: second,
            labelsOnly: true,
          },
        ]);
      })
  );

  it.effect(
    "concurrent creates for a user with no settings row keep the cap and report a taken name",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const run = Runtime.runPromise(yield* Effect.runtime<never>());
        const session = owner(yield* seedAccount("racing"));
        const create = (name: string, index: number) =>
          createLabel(
            db,
            sealed,
            run,
            session,
            {
              ...hiring,
              id: SmartLabelId.make(`slbl_racing-${name}-${index}`),
              name,
            },
            new Date(index)
          ).pipe(Effect.map((write) => write._tag));

        const sameName = yield* Effect.all(
          [create("Hiring", 0), create("hiring", 1)],
          { concurrency: 2 }
        );
        const distinct = yield* Effect.all(
          Array.from({ length: 11 }, (_, index) =>
            create(`Label ${index}`, index + 2)
          ),
          { concurrency: 11 }
        );

        expect([...sameName].sort()).toEqual(["NameTaken", "Saved"]);
        expect(distinct.filter((tag) => tag === "Saved").length).toBe(9);
        expect(distinct.filter((tag) => tag === "LimitReached").length).toBe(2);
      })
  );

  it.effect("a labels-only reclassification never starts a draft", () =>
    Effect.gen(function* () {
      const seeded = yield* seedAccount("relabel-draft");
      const session = owner(seeded);
      yield* deliver(seeded.accountId, {
        id: "relabel-old",
        threadId: "relabel-old",
        from: "Olive Owner <owner@acme.test>",
        to: "Maya Chen <maya@fund.example>",
        labelIds: ["SENT"],
        subject: "Earlier",
        text: "Thanks Maya.",
        minutesAgo: 600,
      });
      const message = yield* deliver(seeded.accountId, {
        id: "relabel-m1",
        threadId: "relabel-thread",
        from: "Maya Chen <maya@fund.example>",
        subject: "Offer letter",
        text: "Can you review the offer letter?",
      });
      scriptJev({ "Offer letter": { needs_reply: 0.9, Hiring: 0.9 } });
      yield* drainAiJobs;

      yield* classify(seeded.accountId, message);
      const afterFull = yield* drainAiJobs;
      yield* (yield* DraftStore).writeSettings(
        owner(seeded),
        { draftsEnabled: true, instructions: "" },
        new Date(0)
      );
      yield* (yield* SmartLabels).create(session, hiring);
      yield* drainAiJobs;
      const relabeled = yield* classify(seeded.accountId, message, true);
      const afterRelabel = yield* drainAiJobs;

      expect(afterFull).toEqual([]);
      expect(relabeled).toBe("classified");
      expect(afterRelabel).toEqual([]);
    })
  );
});
