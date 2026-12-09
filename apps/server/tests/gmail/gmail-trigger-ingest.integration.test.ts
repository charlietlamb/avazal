import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { SearchQuery } from "@avazal/ledger/schema/events-search";
import {
  GMAIL_RESULT,
  LedgerTriggerDraft,
} from "@avazal/ledger/schema/trigger";
import { GmailSync } from "@avazal/ledger/sources/gmail/gmail-sync";
import { EventStore } from "@avazal/ledger/store/event-store";
import { GMAIL_RECEIVED_TYPE } from "@avazal/ledger/triggers/catalogue";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import { mailEventsOf } from "@avazal/mail/testing/mailboxes/fake-gmail-account";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import {
  Clock,
  Duration,
  Effect,
  Fiber,
  Queue,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { MapJob } from "../../../../packages/ledger/src/intake/map-job";
import { FireDispatch } from "../../../../packages/ledger/src/triggers/fire-dispatch";
import { TriggerMatcher } from "../../../../packages/ledger/src/triggers/trigger-matcher";
import { TriggerStore } from "../../../../packages/ledger/src/triggers/trigger-store";
import {
  EnqueuedMailJobs,
  GmailTriggerBackgroundWorkers,
  GmailTriggerIngestHarness,
  GmailWorkerSubscriptions,
} from "./gmail-trigger-ingest-harness";
import { createTriggerMailbox } from "./gmail-trigger-mailbox";

const receiptKey = /"(?:gmailAddition|\w*GrantGeneration|\w*HistoryId)":/i;

const afterReadyPageSettle = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const scan = yield* Effect.gen(function* () {
      yield* TestClock.setTime(now + Duration.toMillis("31 seconds"));
      return yield* effect;
    }).pipe(Effect.provide(TestContext.TestContext), Effect.fork);
    return yield* Effect.flatten(Fiber.await(scan));
  });

it.live(GmailTriggerIngestHarness)("Gmail trigger ingestion", (it) => {
  it.effect(
    "only settles fresh post-arm additions while the Gmail grant works",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const sync = yield* MailSync;
        const jobs = yield* EnqueuedMailJobs;
        const gmail = yield* GmailSync;
        const workersReady = yield* GmailWorkerSubscriptions;
        const mapper = yield* MapJob;
        const events = yield* EventStore;
        const matcher = yield* TriggerMatcher;
        const dispatch = yield* FireDispatch;
        const store = yield* TriggerStore;
        const mailbox = yield* createTriggerMailbox;
        const { accountId, generation, orgId } = mailbox;
        if (!generation) {
          return yield* Effect.dieMessage(
            "Expected the Gmail grant generation"
          );
        }

        const deliver = (subject: string, internalDate?: number) =>
          fake.deliver({
            from: "private-sender@example.test",
            to: fake.emailAddress,
            subject,
            text: "Private body fixture",
            ...(internalDate === undefined ? {} : { internalDate }),
          });
        const hydrate = Effect.gen(function* () {
          const queued = yield* Queue.takeAll(jobs);
          const pending = Array.from(queued).flatMap((job) =>
            job._tag === "HydrateMessages" && job.accountId === accountId
              ? job.messageIds
              : []
          );
          expect(pending).toHaveLength(1);
          yield* sync.hydrateMessages(accountId, pending);
        });
        const profileCalls = Effect.map(
          fake.requests(),
          (requests) =>
            requests.filter(({ path }) => path.endsWith("/profile")).length
        );
        const match = matcher.match(orgId);
        const scanReady = afterReadyPageSettle(gmail.runOnce);
        const received = mailbox.asOwner(
          events.search(
            Schema.decodeUnknownSync(SearchQuery)({
              type: GMAIL_RECEIVED_TYPE,
              format: "detailed",
              limit: 10,
            })
          )
        );

        expect(yield* mailbox.asOwner(store.gmailMailbox)).toBeUndefined();
        const imported = yield* deliver("Imported before arming");
        yield* sync.backfillPage(accountId, { phase: "headers" });
        yield* sync.backfillPage(accountId, { phase: "sentBodies" });
        yield* Queue.takeAll(jobs);
        expect(yield* mailbox.receipt(imported.id)).toEqual([
          { generation: null, historyId: null },
        ]);

        const beforeArm = yield* deliver("Already in Gmail at arming");
        expect(yield* mailbox.asOwner(store.gmailMailbox)).toEqual({
          id: accountId,
          email: fake.emailAddress,
        });
        const profilesAfterBackfill = yield* profileCalls;
        const trigger = yield* mailbox.asOwner(
          store.create(
            Schema.decodeUnknownSync(LedgerTriggerDraft)({
              name: "Gmail arrives",
              scope: "personal",
              when: {
                sources: [{ _tag: "GmailReceived", mailboxId: accountId }],
              },
              prompt: GMAIL_RESULT,
              routes: [{ _tag: "InAvazal" }],
            })
          )
        );
        expect(trigger.enabled).toBe(true);
        expect(yield* profileCalls).toBe(profilesAfterBackfill + 1);

        yield* sync.sync(accountId, "push", String(beforeArm.historyId));
        yield* hydrate;
        expect(yield* mailbox.receipt(beforeArm.id)).toEqual([
          {
            generation,
            historyId: String(beforeArm.historyId),
          },
        ]);
        expect(yield* scanReady).toBe(2);
        expect(yield* mapper.runOnce).toBe(2);
        expect(
          (yield* received).items.map(({ subject }) => String(subject)).sort()
        ).toEqual([`gmail:${imported.id}`, `gmail:${beforeArm.id}`].sort());
        expect(yield* match).toBe(0);
        expect(yield* dispatch.runOnce).toBe(0);

        const oldImport = yield* deliver(
          "Imported with an old Gmail internal date",
          (yield* Clock.currentTimeMillis) - Duration.toMillis("1 day")
        );
        yield* sync.sync(accountId, "push", String(oldImport.historyId));
        yield* hydrate;
        expect(yield* mailbox.receipt(oldImport.id)).toEqual([
          { generation: null, historyId: null },
        ]);
        expect(yield* scanReady).toBe(1);
        expect(yield* mapper.runOnce).toBe(1);
        expect(yield* match).toBe(0);

        const fresh = yield* deliver(
          "Private subject of a fresh Gmail-side import",
          yield* Clock.currentTimeMillis
        );
        yield* sync.sync(accountId, "push", String(fresh.historyId));
        expect(yield* mailbox.receipt(fresh.id)).toEqual([
          {
            generation,
            historyId: String(fresh.historyId),
          },
        ]);
        expect(yield* scanReady).toBe(0);
        yield* hydrate;
        expect(
          (yield* mailEventsOf(accountId)).slice(-2).map(({ type }) => type)
        ).toEqual(["message.synced", "message.ready"]);

        expect(yield* scanReady).toBe(1);
        const runsOf = mailbox.asOwner(store.runs({ triggerId: trigger.id }));
        yield* Effect.gen(function* () {
          yield* workersReady;
          expect(yield* mapper.runOnce).toBe(1);
          const event = (yield* received).items.find(
            ({ subject }) => subject === `gmail:${fresh.id}`
          );
          expect(event).toMatchObject({
            title: "Private subject of a fresh Gmail-side import",
            text: "Private body fixture",
          });
          const serializedEvent = JSON.stringify(event);
          expect(serializedEvent).not.toMatch(receiptKey);
          expect(serializedEvent).not.toContain(generation);
          const settled = yield* eventually(
            runsOf,
            (runs) => runs.some(({ settledAt }) => settledAt !== null),
            5000
          );
          expect(settled).toHaveLength(1);
          expect(settled[0]?.status).toBe("sent");
        }).pipe(Effect.provide(GmailTriggerBackgroundWorkers));

        expect(yield* profileCalls).toBe(profilesAfterBackfill + 2);

        yield* sync.sync(accountId, "push", String(fresh.historyId));
        expect(yield* scanReady).toBe(0);
        expect(yield* mapper.runOnce).toBe(0);
        expect(yield* match).toBe(0);
        expect(yield* dispatch.runOnce).toBe(0);
        const denied = yield* deliver("Grant revoked before dispatch");
        yield* sync.sync(accountId, "push", String(denied.historyId));
        yield* hydrate;
        expect(yield* scanReady).toBe(1);
        expect(yield* mapper.runOnce).toBe(1);
        expect(yield* match).toBe(1);
        yield* fake.revokeToken();
        expect(yield* dispatch.runOnce).toBe(1);
        expect(yield* dispatch.runOnce).toBe(0);

        const runs = yield* runsOf;
        expect(runs).toHaveLength(2);
        expect(runs.find(({ status }) => status === "not_sent")).toMatchObject({
          destination: { _tag: "InAvazal" },
          reason: "no_longer_matches",
        });
        const successful = runs.find(({ status }) => status === "sent");
        expect(successful).toMatchObject({
          triggerId: trigger.id,
          destination: { _tag: "InAvazal" },
          status: "sent",
          eventLabel: GMAIL_RESULT,
          chain: null,
          reason: null,
        });
        expect(successful).not.toHaveProperty("sourceUrl");
        expect(JSON.stringify(runs)).not.toContain("Private");
        expect(yield* mailbox.asOwner(store.gmailMailbox)).toBeUndefined();
      })
  );
});
