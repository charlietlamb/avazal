import { expect } from "bun:test";
import { Compose } from "@avazal/ai/compose";
import { Database } from "@avazal/db/client";
import { account, mailAccount, mailSyncState } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import type { MailAccountId } from "@avazal/mail/account";
import { MailProvider } from "@avazal/mail/mail-provider";
import { Outbox } from "@avazal/mail/outbox";
import { OutboxRepository } from "@avazal/mail/outbox-repository";
import { newMessageId, OutgoingEmail } from "@avazal/mail/outgoing";
import { TestOutboxQueueResources } from "@avazal/mail/test-outbox-queue";
import type { Session } from "@avazal/schema/mail";
import type { OutboxId } from "@avazal/schema/outbox";
import { EmailAddress } from "@avazal/schema/recipient";
import { it } from "@avazal/testing/effect-test";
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
  eventually,
  ServicesHarness,
  TEST_OUTBOX_CONFIG,
  wait,
} from "./worker-harness";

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
        .update(mailSyncState)
        .set({
          tokenFailures: 2,
          tokenFailingSince: new Date(Date.now() - 16 * 60_000),
        })
        .where(eq(mailSyncState.accountId, sender.accountId));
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

const gmailSender = onceConnected("outbox");
const revokedSender = onceConnected("outbox-revoked");
const composeSender = onceConnected("outbox-compose");
const laterSender = onceConnected("outbox-later");

const HOP = Duration.minutes(15);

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
    "a crash after Gmail accepts and before finish sends exactly once after the lease expires",
    () =>
      Effect.gen(function* () {
        const sender = yield* gmailSender;
        const outbox = yield* Outbox;
        const repository = yield* OutboxRepository;
        const { email, outboxId } = yield* enqueue(sender, "crash");
        const claimedAt = new Date(yield* Clock.currentTimeMillis);
        const claimed = yield* repository.claim(outboxId, claimedAt, claimedAt);
        yield* (yield* MailProvider)
          .mailbox(sender.accountId, "realtime")
          .send({ ...email, attachments: [] })
          .pipe(Effect.orDie);

        yield* wait(Duration.toMillis(TEST_OUTBOX_CONFIG.lease) + 100);
        const swept = yield* outbox.sweep();
        yield* outbox.deliver(outboxId);
        const entry = yield* entryOf(sender.owner, outboxId);

        expect(Option.map(claimed, ({ status }) => status)).toEqual(
          Option.some("sending")
        );
        expect(swept).toBeGreaterThanOrEqual(1);
        expect({ status: entry.status, attempts: entry.attempts }).toEqual({
          status: "sent",
          attempts: 2,
        });
        expect(yield* sentWith(email.messageId)).toBe(1);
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
          outcomes.every(
            ({ status, sends }) =>
              (status === "cancelled" && sends === 0) ||
              (status === "sent" && sends === 1)
          )
        ).toBe(true);
        expect(outcomes.length).toBe(12);
      })
  );

  it.effect(
    "a RateLimited burst retries after the retry-after and sends once",
    () =>
      Effect.gen(function* () {
        const sender = yield* gmailSender;
        const outbox = yield* Outbox;
        const { email, outboxId } = yield* enqueue(sender, "burst");
        yield* (yield* GmailFake).rateLimit("1 second");

        yield* outbox.deliver(outboxId);
        const released = yield* entryOf(sender.owner, outboxId);
        const entry = yield* eventually(
          Effect.zipRight(
            outbox.deliver(outboxId),
            entryOf(sender.owner, outboxId)
          ),
          ({ status }) => status === "sent",
          10_000
        );

        expect({
          status: released.status,
          attempts: released.attempts,
        }).toEqual({ status: "scheduled", attempts: 1 });
        expect(
          released.sendAt.getTime() - released.updatedAt.getTime()
        ).toBeGreaterThanOrEqual(900);
        expect(entry.attempts).toBeGreaterThan(1);
        expect(yield* sentWith(email.messageId)).toBe(1);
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
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* repository.claim(outboxId, now, now);
        yield* repository.finish(
          { id: outboxId, claimedAt: now },
          { providerMessageId: "gm-crashed", providerThreadId: "gm-thread" },
          now
        );
        const beforeSweep = yield* Effect.either(
          compose.get(sender.owner, draft.id)
        );
        yield* outbox.sweep();
        const withinGrace = yield* Effect.either(
          compose.get(sender.owner, draft.id)
        );
        yield* wait(300);
        yield* outbox.sweep();
        const afterSweep = yield* Effect.flip(
          compose.get(sender.owner, draft.id)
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

        yield* outbox.deliver(outboxId);
        const failed = yield* entryOf(sender.owner, outboxId);
        const sendRequests = (yield* fake.requests()).filter(({ path }) =>
          path.endsWith("/messages/send")
        ).length;
        yield* outbox.sweep();
        yield* outbox.deliver(outboxId);

        expect({ status: failed.status, lastError: failed.lastError }).toEqual({
          status: "failed",
          lastError: { _tag: "ReconnectRequired" },
        });
        expect((yield* accountState(sender.accountId))?.status).toBe(
          "ReauthRequired"
        );
        expect(
          (yield* fake.requests()).filter(({ path }) =>
            path.endsWith("/messages/send")
          ).length
        ).toBe(sendRequests);
        expect((yield* entryOf(sender.owner, outboxId)).attempts).toBe(1);
        expect(yield* sentWith(email.messageId)).toBe(0);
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
        }).pipe(Effect.provide(TestContext.TestContext));
      })
  );
});
