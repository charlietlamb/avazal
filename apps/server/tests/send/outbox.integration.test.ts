import { expect } from "bun:test";
import { Compose } from "@avazal/ai/services/compose/compose";
import { Database } from "@avazal/db/client";
import { account, mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { newMessageId, OutgoingEmail } from "@avazal/mail/domain/mime/outgoing";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import { OutboxRepository } from "@avazal/mail/repositories/outbox/outbox";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { TestOutboxQueueResources } from "@avazal/mail/services/outbox/test-outbox-queue";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { ReceiveMessageCommand } from "@aws-sdk/client-sqs";
import { eq } from "drizzle-orm";
import {
  Clock,
  Duration,
  Effect,
  Option,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  accountState,
  connectWithSession,
  ServicesHarness,
  TEST_OUTBOX_CONFIG,
} from "../worker/worker-harness";
import {
  gmailCalls,
  outboxRow,
  sentWithMessageId,
  wakingSleeps,
} from "./outbox-rows";

interface Sender {
  readonly accountId: MailAccountId;
  readonly email: string;
  readonly owner: Session;
}

const connectSender = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { accountId } = yield* connectWithSession(slug);
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          organizationId: mailAccount.organizationId,
          userId: mailAccount.userId,
          email: mailAccount.email,
        })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId))
    );
    const sender: Sender = {
      accountId,
      owner: {
        organizationId: row?.organizationId ?? "",
        userId: row?.userId ?? "",
      },
      email: row?.email ?? "",
    };
    return sender;
  });

const onceConnected = (slug: string) => {
  let connected: Sender | undefined;
  return Effect.gen(function* () {
    connected ??= yield* connectSender(slug);
    return connected;
  });
};

const failingSinceLongAgo = (sender: Sender) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db
        .update(account)
        .set({ accessTokenExpiresAt: new Date(Date.now() - 60_000) })
        .where(eq(account.userId, sender.owner.userId));
      await db
        .update(mailAccount)
        .set({
          tokenFailures: 2,
          tokenFailingSince: new Date(Date.now() - 16 * 60_000),
        })
        .where(eq(mailAccount.id, sender.accountId));
    })
  );

const emailFrom = (from: string, subject: string) =>
  Effect.gen(function* () {
    const messageId = yield* newMessageId(from.split("@")[1] ?? "");
    return yield* Schema.decodeUnknown(OutgoingEmail)({
      from: { email: from },
      to: [{ email: "ada@example.com" }],
      cc: [],
      bcc: [],
      subject,
      body: { text: `${subject} body` },
      messageId,
      attachments: [],
    }).pipe(Effect.orDie);
  });

const enqueue = (sender: Sender, subject: string, sendAt?: Date) =>
  Effect.gen(function* () {
    const email = yield* emailFrom(sender.email, subject);
    const receipt = yield* (yield* Outbox).enqueue(sender.owner, {
      accountId: sender.accountId,
      email,
      source: "compose",
      sourceId: `mcmp_${subject}`,
      acknowledged: [],
      attach: () => Effect.succeed(true),
      ...(sendAt === undefined ? {} : { sendAt }),
    });
    return { email, outboxId: receipt.outboxId };
  });

const sentWith = (messageId: string) =>
  Effect.map(
    Effect.flatMap(GmailFake, (fake) => fake.sent()),
    (sent) => sent.filter((message) => message.messageId === messageId).length
  );

const entryOf = (owner: Session, id: OutboxId) =>
  Effect.flatMap(Outbox, (outbox) => outbox.get(owner, id)).pipe(Effect.orDie);

const callsSince = (before: number) =>
  Effect.map(gmailCalls, (calls) => calls.slice(before));

const lookup = (messageId: string) =>
  `GET /messages?q=rfc822msgid:${messageId}&includeSpamTrash=true&maxResults=1`;

const fromNow = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Clock.currentTimeMillis, (start) =>
    Effect.zipRight(TestClock.setTime(start), effect).pipe(
      Effect.provide(TestContext.TestContext)
    )
  );

const justPast = (duration: Duration.Duration) =>
  Duration.sum(duration, Duration.millis(1));

const gmailSender = onceConnected("outbox");
const revokedSender = onceConnected("outbox-revoked");
const composeSender = onceConnected("outbox-compose");
const laterSender = onceConnected("outbox-later");

const HOP = Duration.minutes(15);

const queuedJobs = Effect.gen(function* () {
  const queue = yield* TestOutboxQueueResources;
  const name = "record-outbox-delays";
  const sent: { body: string; delaySeconds: number | undefined }[] = [];
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      queue.client.middlewareStack.add(
        (next) => (args) => {
          const input = args.input as {
            readonly DelaySeconds?: number;
            readonly MessageBody?: string;
          };
          if (input.MessageBody !== undefined) {
            sent.push({
              body: input.MessageBody,
              delaySeconds: input.DelaySeconds,
            });
          }
          return next(args);
        },
        { step: "initialize", name }
      )
    ),
    () => Effect.sync(() => queue.client.middlewareStack.remove(name))
  );
  return sent;
});

it.live(ServicesHarness, 90_000)("Outbox against gmail-fake", (it) => {
  it.effect(
    "enqueue puts a DeliverOutbox job on the standard queue that stays hidden until send_at",
    () =>
      Effect.gen(function* () {
        const sender = yield* gmailSender;
        const queue = yield* TestOutboxQueueResources;
        const receive = Effect.promise(() =>
          queue.client.send(
            new ReceiveMessageCommand({
              QueueUrl: queue.queueUrl,
              MaxNumberOfMessages: 10,
              WaitTimeSeconds: 0,
            })
          )
        ).pipe(Effect.map((output) => output.Messages ?? []));
        const now = yield* Clock.currentTimeMillis;

        const { outboxId } = yield* enqueue(
          sender,
          "delayed",
          new Date(now + 2000)
        );
        const body = JSON.stringify({ _tag: "DeliverOutbox", outboxId });
        const early = (yield* receive).filter(({ Body }) => Body === body);
        const late = yield* eventually(
          Effect.map(receive, (messages) =>
            messages.filter(({ Body }) => Body === body)
          ),
          (messages) => messages.length > 0,
          10_000
        );
        const arrivedAfter = (yield* Clock.currentTimeMillis) - now;

        expect(early).toEqual([]);
        expect(late.map(({ Body }) => Body)).toEqual([body]);
        expect(arrivedAfter).toBeGreaterThanOrEqual(1900);
      })
  );

  it.effect(
    "a crash after Gmail accepts and before finish reconciles by Message-ID on the next attempt and never sends twice",
    () =>
      Effect.gen(function* () {
        const sender = yield* gmailSender;
        const outbox = yield* Outbox;
        const repository = yield* OutboxRepository;
        const { email, outboxId } = yield* enqueue(sender, "crash");
        const callsBefore = (yield* gmailCalls).length;
        const { claimed, swept } = yield* fromNow(
          Effect.gen(function* () {
            const claimedAt = new Date(yield* Clock.currentTimeMillis);
            const claim = yield* repository.claim(
              outboxId,
              claimedAt,
              claimedAt
            );
            yield* (yield* MailProvider)
              .mailbox(sender.accountId, "realtime")
              .send({ ...email, attachments: [] })
              .pipe(Effect.orDie);
            yield* TestClock.adjust(justPast(TEST_OUTBOX_CONFIG.lease));
            const sweptRows = yield* outbox.sweep();
            yield* wakingSleeps(outbox.deliver(outboxId));
            return { claimed: claim, swept: sweptRows };
          })
        );
        const row = yield* outboxRow(outboxId);
        const delivered = yield* sentWithMessageId(email.messageId);

        expect(Option.map(claimed, ({ status }) => status)).toEqual(
          Option.some("sending")
        );
        expect(swept).toBeGreaterThanOrEqual(1);
        expect(delivered.length).toBe(1);
        expect({
          status: row?.status,
          attempts: row?.attempts,
          lastError: row?.lastError,
          claimedAt: row?.claimedAt,
          providerMessageId: row?.providerMessageId,
          providerThreadId: row?.providerThreadId,
          settled: row?.settledAt instanceof Date,
        }).toEqual({
          status: "sent",
          attempts: 2,
          lastError: null,
          claimedAt: null,
          providerMessageId: delivered[0]?.id,
          providerThreadId: delivered[0]?.threadId,
          settled: true,
        });
        expect(yield* callsSince(callsBefore)).toEqual([
          "POST /messages/send",
          lookup(email.messageId),
        ]);
      })
  );

  it.effect(
    "undo racing deliver ends each row cancelled with no send or sent with one, never both",
    () =>
      Effect.gen(function* () {
        const sender = yield* gmailSender;
        const outbox = yield* Outbox;
        const rows = yield* Effect.forEach(
          Array.from({ length: 12 }, (_, index) => index),
          (index) => enqueue(sender, `race-${index}`)
        );

        yield* Effect.forEach(
          rows,
          ({ outboxId }) =>
            Effect.all(
              [
                Effect.either(outbox.cancel(sender.owner, outboxId)),
                outbox.deliver(outboxId),
              ],
              { concurrency: 2 }
            ),
          { concurrency: 4 }
        );
        const outcomes = yield* Effect.forEach(rows, ({ email, outboxId }) =>
          Effect.all({
            status: Effect.map(
              entryOf(sender.owner, outboxId),
              ({ status }) => status
            ),
            sends: sentWith(email.messageId),
          })
        );

        expect(
          outcomes.filter(
            ({ status, sends }) =>
              !(
                (status === "cancelled" && sends === 0) ||
                (status === "sent" && sends === 1)
              )
          )
        ).toEqual([]);
        expect(outcomes.length).toBe(12);
      })
  );
});

const AT = new Date("2099-01-05T09:30:00.000Z").getTime();

const underClock = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(AT);
    return yield* effect;
  }).pipe(Effect.provide(TestContext.TestContext));

const snapshotOf = (outboxId: OutboxId) =>
  Effect.map(outboxRow(outboxId), (row) => ({
    status: row?.status,
    attempts: row?.attempts,
    lastError: row?.lastError,
    sendAt: row?.sendAt.getTime(),
  }));

const deliverAt = (millis: number, outboxId: OutboxId) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(millis);
    yield* wakingSleeps(
      Effect.flatMap(Outbox, (outbox) => outbox.deliver(outboxId))
    );
    return yield* snapshotOf(outboxId);
  });

const retrySender = onceConnected("outbox-retry");

it.live(ServicesHarness, 90_000)("Outbox retries against gmail-fake", (it) => {
  it.effect(
    "RateLimited releases the row until the retry-after, then reconciles and sends once",
    () =>
      underClock(
        Effect.gen(function* () {
          const sender = yield* retrySender;
          const fake = yield* GmailFake;
          const { email, outboxId } = yield* enqueue(sender, "rate-limited");
          const callsBefore = (yield* gmailCalls).length;
          yield* fake.rateLimit("10 minutes");

          const released = yield* deliverAt(AT, outboxId);
          const early = yield* deliverAt(AT + 599_999, outboxId);
          const callsWhileLimited = yield* callsSince(callsBefore);
          yield* fake
            .rateLimit(Duration.zero)
            .pipe(Effect.withClock(Clock.make()));
          const sent = yield* deliverAt(AT + 600_000, outboxId);
          const row = yield* outboxRow(outboxId);

          expect(released).toEqual({
            status: "scheduled",
            attempts: 1,
            lastError: null,
            sendAt: AT + 600_000,
          });
          expect(early).toEqual(released);
          expect(callsWhileLimited).toEqual(["POST /messages/send"]);
          expect(sent).toEqual({
            status: "sent",
            attempts: 2,
            lastError: null,
            sendAt: AT + 600_000,
          });
          expect(row?.settledAt).toEqual(new Date(AT + 600_000));
          expect(yield* callsSince(callsBefore)).toEqual([
            "POST /messages/send",
            lookup(email.messageId),
            "POST /messages/send",
          ]);
          expect(
            (yield* sentWithMessageId(email.messageId)).map(
              ({ subject }) => subject
            )
          ).toEqual(["rate-limited"]);
        })
      )
  );

  it.effect(
    "a Gmail 5xx retries with exponential backoff, checking Gmail before each resend",
    () =>
      underClock(
        Effect.gen(function* () {
          const sender = yield* retrySender;
          const fake = yield* GmailFake;
          const { email, outboxId } = yield* enqueue(sender, "transient");
          const callsBefore = (yield* gmailCalls).length;
          yield* fake.failNext("/messages/send", 503);
          yield* fake.failNext("/messages/send", 503);

          const first = yield* deliverAt(AT, outboxId);
          const firstSendAt = first.sendAt ?? 0;
          const early = yield* deliverAt(firstSendAt - 1, outboxId);
          const second = yield* deliverAt(firstSendAt, outboxId);
          const secondSendAt = second.sendAt ?? 0;
          const sent = yield* deliverAt(secondSendAt, outboxId);

          expect({
            status: first.status,
            attempts: first.attempts,
            lastError: first.lastError,
          }).toEqual({ status: "scheduled", attempts: 1, lastError: null });
          expect(firstSendAt - AT).toBeGreaterThanOrEqual(40);
          expect(firstSendAt - AT).toBeLessThanOrEqual(60);
          expect(early).toEqual(first);
          expect({
            status: second.status,
            attempts: second.attempts,
            lastError: second.lastError,
          }).toEqual({ status: "scheduled", attempts: 2, lastError: null });
          expect(secondSendAt - firstSendAt).toBeGreaterThanOrEqual(80);
          expect(secondSendAt - firstSendAt).toBeLessThanOrEqual(120);
          expect({ status: sent.status, attempts: sent.attempts }).toEqual({
            status: "sent",
            attempts: 3,
          });
          expect(yield* callsSince(callsBefore)).toEqual([
            "POST /messages/send",
            lookup(email.messageId),
            "POST /messages/send",
            lookup(email.messageId),
            "POST /messages/send",
          ]);
          expect((yield* sentWithMessageId(email.messageId)).length).toBe(1);
        })
      )
  );

  it.effect(
    "eight failed attempts end the row failed with RetriesExhausted and nothing sent",
    () =>
      underClock(
        Effect.gen(function* () {
          const sender = yield* retrySender;
          const fake = yield* GmailFake;
          const { email, outboxId } = yield* enqueue(sender, "exhausted");
          const callsBefore = (yield* gmailCalls).length;
          for (let failure = 0; failure < 8; failure += 1) {
            yield* fake.failNext("/messages/send", 503);
          }

          const statuses: string[] = [];
          let dueAt = AT;
          for (let attempt = 1; attempt <= 9; attempt += 1) {
            const snapshot = yield* deliverAt(dueAt, outboxId);
            statuses.push(`${snapshot.status}:${snapshot.attempts}`);
            dueAt = Math.max(snapshot.sendAt ?? 0, dueAt + 1);
          }
          const row = yield* outboxRow(outboxId);
          const calls = yield* callsSince(callsBefore);

          expect(statuses).toEqual([
            "scheduled:1",
            "scheduled:2",
            "scheduled:3",
            "scheduled:4",
            "scheduled:5",
            "scheduled:6",
            "scheduled:7",
            "failed:8",
            "failed:8",
          ]);
          expect({
            status: row?.status,
            attempts: row?.attempts,
            lastError: row?.lastError,
            providerMessageId: row?.providerMessageId,
            settled: row?.settledAt instanceof Date,
          }).toEqual({
            status: "failed",
            attempts: 8,
            lastError: { _tag: "RetriesExhausted", reason: "gmail 503" },
            providerMessageId: null,
            settled: true,
          });
          expect(calls).toEqual([
            "POST /messages/send",
            ...Array.from({ length: 7 }, () => [
              lookup(email.messageId),
              "POST /messages/send",
            ]).flat(),
          ]);
          expect(yield* sentWithMessageId(email.messageId)).toEqual([]);
        })
      )
  );

  it.effect(
    "reschedule racing deliver on a due row either moves send_at with no send, or sends once and answers AlreadySent",
    () =>
      Effect.gen(function* () {
        const sender = yield* retrySender;
        const outbox = yield* Outbox;
        const rows = yield* Effect.forEach(
          Array.from({ length: 12 }, (_, index) => index),
          (index) => enqueue(sender, `reschedule-race-${index}`)
        );
        const later = new Date(
          (yield* Clock.currentTimeMillis) + Duration.toMillis("1 hour")
        );

        const answers = yield* Effect.forEach(
          rows,
          ({ outboxId }) =>
            Effect.all(
              [
                Effect.match(outbox.reschedule(sender.owner, outboxId, later), {
                  onFailure: (error) =>
                    error._tag === "AlreadySent"
                      ? `AlreadySent:${error.status}`
                      : error._tag,
                  onSuccess: () => "moved",
                }),
                outbox.deliver(outboxId),
              ],
              { concurrency: 2 }
            ).pipe(Effect.map(([answer]) => answer)),
          { concurrency: 4 }
        );
        const outcomes = yield* Effect.forEach(
          rows,
          ({ email, outboxId }, index) =>
            Effect.map(
              Effect.all({
                row: outboxRow(outboxId),
                sent: sentWithMessageId(email.messageId),
              }),
              ({ row, sent }) =>
                [
                  answers[index],
                  row?.status,
                  row?.sendAt.getTime() === later.getTime(),
                  sent.length,
                ].join(" ")
            )
        );

        expect(
          outcomes.filter(
            (outcome) =>
              outcome !== "moved scheduled true 0" &&
              outcome !== "AlreadySent:sent sent false 1" &&
              outcome !== "AlreadySent:sending sent false 1"
          )
        ).toEqual([]);
        expect(outcomes.length).toBe(12);
      })
  );
});

it.live(ServicesHarness, 90_000)("Compose through the outbox", (it) => {
  it.effect(
    "a queued compose send hides the draft and conflicts on resend, and undo restores it",
    () =>
      Effect.gen(function* () {
        const sender = yield* composeSender;
        const compose = yield* Compose;
        const outbox = yield* Outbox;
        const draft = yield* compose.create(sender.owner, {
          from: null,
          to: [{ email: EmailAddress.make("ada@example.com") }],
          cc: [],
          bcc: [],
          subject: "Undo me",
          body: "Not yet.",
          attachments: [],
        });
        const listed = Effect.map(compose.list(sender.owner), (drafts) =>
          drafts.map(({ subject }) => subject)
        );

        const before = yield* listed;
        const receipt = yield* compose.send(sender.owner, draft.id, {});
        const whileQueued = yield* listed;
        const resend = yield* Effect.flip(
          compose.send(sender.owner, draft.id, {})
        );
        const cancelled = yield* outbox.cancel(sender.owner, receipt.outboxId);
        const afterUndo = yield* listed;
        const sentAgain = yield* compose.send(sender.owner, draft.id, {});
        yield* outbox.deliver(sentAgain.outboxId);

        expect(before).toEqual(["Undo me"]);
        expect(whileQueued).toEqual([]);
        expect(resend._tag).toBe("ComposeSending");
        expect(cancelled.status).toBe("cancelled");
        expect(afterUndo).toEqual(["Undo me"]);
        expect(yield* listed).toEqual([]);
        expect(
          (yield* Effect.flip(compose.get(sender.owner, draft.id)))._tag
        ).toBe("ComposeNotFound");
      })
  );

  it.effect(
    "a crash after the sent write and before settle leaves the compose draft until the sweep deletes it",
    () =>
      Effect.gen(function* () {
        const sender = yield* composeSender;
        const compose = yield* Compose;
        const outbox = yield* Outbox;
        const repository = yield* OutboxRepository;
        const draft = yield* compose.create(sender.owner, {
          from: null,
          to: [{ email: EmailAddress.make("ada@example.com") }],
          cc: [],
          bcc: [],
          subject: "Crash before settle",
          body: "Once.",
          attachments: [],
        });
        const { outboxId } = yield* compose.send(sender.owner, draft.id, {});
        const { beforeSweep, withinGrace, afterSweep } = yield* fromNow(
          Effect.gen(function* () {
            const now = new Date(yield* Clock.currentTimeMillis);
            yield* repository.claim(outboxId, now, now);
            yield* repository.finish(
              { id: outboxId, accountId: sender.accountId, claimedAt: now },
              {
                providerMessageId: "gm-crashed",
                providerThreadId: "gm-thread",
              },
              now
            );
            const before = yield* Effect.either(
              compose.get(sender.owner, draft.id)
            );
            yield* outbox.sweep();
            const within = yield* Effect.either(
              compose.get(sender.owner, draft.id)
            );
            yield* TestClock.adjust(justPast(TEST_OUTBOX_CONFIG.settleGrace));
            yield* outbox.sweep();
            const after = yield* Effect.flip(
              compose.get(sender.owner, draft.id)
            );
            return {
              beforeSweep: before,
              withinGrace: within,
              afterSweep: after,
            };
          })
        );

        expect([beforeSweep._tag, withinGrace._tag]).toEqual([
          "Right",
          "Right",
        ]);
        expect(afterSweep._tag).toBe("ComposeNotFound");
        expect(
          (yield* entryOf(sender.owner, outboxId)).settledAt
        ).toBeInstanceOf(Date);
      })
  );
});

it.live(ServicesHarness, 90_000)("Outbox with a revoked token", (it) => {
  it.effect(
    "fails with ReconnectRequired, flags the account ReauthRequired, and never sends again",
    () =>
      Effect.gen(function* () {
        const sender = yield* revokedSender;
        const fake = yield* GmailFake;
        const outbox = yield* Outbox;
        const { email, outboxId } = yield* enqueue(sender, "revoked");
        yield* fake.revokeToken();
        yield* failingSinceLongAgo(sender);

        const callsBefore = (yield* gmailCalls).length;

        yield* outbox.deliver(outboxId);
        const failed = yield* outboxRow(outboxId);
        yield* outbox.sweep();
        yield* outbox.deliver(outboxId);

        expect({
          status: failed?.status,
          attempts: failed?.attempts,
          lastError: failed?.lastError,
          claimedAt: failed?.claimedAt,
          providerMessageId: failed?.providerMessageId,
          settled: failed?.settledAt instanceof Date,
        }).toEqual({
          status: "failed",
          attempts: 1,
          lastError: { _tag: "ReconnectRequired" },
          claimedAt: null,
          providerMessageId: null,
          settled: true,
        });
        expect((yield* accountState(sender.accountId))?.status).toBe(
          "ReauthRequired"
        );
        expect(yield* outboxRow(outboxId)).toEqual(failed);
        expect(yield* callsSince(callsBefore)).toEqual([]);
        expect(yield* sentWithMessageId(email.messageId)).toEqual([]);
      })
  );
});

it.live(ServicesHarness, 90_000)("Send later against gmail-fake", (it) => {
  it.effect(
    "a send scheduled three hours out delivers within a minute of send_at and not before, and the sweep catches a missed wake-up",
    () =>
      Effect.gen(function* () {
        const sender = yield* laterSender;
        const outbox = yield* Outbox;
        const queued = yield* queuedJobs;
        const delaysOf = (outboxId: OutboxId) =>
          queued
            .filter(({ body }) => body.includes(outboxId))
            .map(({ delaySeconds }) => delaySeconds);
        return yield* Effect.gen(function* () {
          yield* TestClock.setTime(Date.now());
          const start = yield* Clock.currentTimeMillis;
          const sendAt = new Date(start + Duration.toMillis("3 hours"));
          const woken = yield* enqueue(sender, "later", sendAt);
          const missed = yield* enqueue(sender, "later-missed", sendAt);
          const hops: { minutes: number; status: string; sends: number }[] = [];
          for (let hop = 1; hop <= 11; hop += 1) {
            yield* TestClock.adjust(HOP);
            yield* outbox.deliver(woken.outboxId);
            hops.push({
              minutes: ((yield* Clock.currentTimeMillis) - start) / 60_000,
              status: (yield* entryOf(sender.owner, woken.outboxId)).status,
              sends: yield* sentWith(woken.email.messageId),
            });
          }
          yield* TestClock.adjust(Duration.subtract(HOP, Duration.seconds(1)));
          yield* outbox.deliver(woken.outboxId);
          const oneSecondEarly = {
            status: (yield* entryOf(sender.owner, woken.outboxId)).status,
            sends: yield* sentWith(woken.email.messageId),
            swept: yield* outbox.sweep(),
          };
          yield* TestClock.adjust("1 second");
          yield* outbox.deliver(woken.outboxId);
          const sent = yield* entryOf(sender.owner, woken.outboxId);
          yield* TestClock.adjust("30 seconds");
          const swept = yield* outbox.sweep();
          yield* outbox.deliver(missed.outboxId);
          const caught = yield* entryOf(sender.owner, missed.outboxId);

          expect(hops).toEqual(
            Array.from({ length: 11 }, (_, index) => ({
              minutes: (index + 1) * 15,
              status: "scheduled",
              sends: 0,
            }))
          );
          expect(oneSecondEarly).toEqual({
            status: "scheduled",
            sends: 0,
            swept: 0,
          });
          expect(sent.status).toBe("sent");
          expect(sent.updatedAt.getTime() - sendAt.getTime()).toBe(0);
          expect(yield* sentWith(woken.email.messageId)).toBe(1);
          expect(swept).toBe(1);
          expect(caught.status).toBe("sent");
          expect(caught.updatedAt.getTime() - sendAt.getTime()).toBe(30_000);
          expect(yield* sentWith(missed.email.messageId)).toBe(1);
          expect(delaysOf(woken.outboxId)).toEqual([
            ...Array.from({ length: 12 }, () => 900),
            1,
          ]);
          expect(delaysOf(missed.outboxId)).toEqual([900, 0]);
        }).pipe(Effect.provide(TestContext.TestContext));
      }).pipe(Effect.scoped)
  );
});
