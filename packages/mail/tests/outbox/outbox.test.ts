import { describe, expect } from "bun:test";
import { delaySeconds } from "@avazal/jobs";
import { MailAccountId } from "@avazal/schema/mail/events";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import {
  Clock,
  ConfigProvider,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
  TestClock,
} from "effect";
import { OutgoingEmail } from "../../src/domain/mime/outgoing";
import { Outbox, OutboxLive } from "../../src/services/outbox/outbox";
import { OutboxConfigLive } from "../../src/services/outbox/outbox-config";
import { outboxFakes } from "./outbox-fakes";

const OWNER = { organizationId: "org_1", userId: "usr_1" };
const STRANGER = { organizationId: "org_1", userId: "usr_2" };
const ACCOUNT = MailAccountId.make("macc_1");

const email = Schema.decodeUnknownSync(OutgoingEmail)({
  from: { email: "olive@acme.test", name: "Olive Owner" },
  to: [{ email: "maya@fund.example" }],
  cc: [],
  bcc: [],
  subject: "Term sheet",
  body: { text: "Signed." },
  messageId: "<mmid_1@acme.test>",
  attachments: [],
});

const request = (sendAt?: Date, attached = true) => ({
  accountId: ACCOUNT,
  email,
  source: "compose" as const,
  sourceId: "mcmp_1",
  acknowledged: [],
  attach: () => Effect.succeed(attached),
  ...(sendAt === undefined ? {} : { sendAt }),
});

const withOutbox = <A, E>(
  fakes: ReturnType<typeof outboxFakes>,
  body: Effect.Effect<A, E, Outbox>
) => body.pipe(Effect.provide(OutboxLive.pipe(Layer.provide(fakes.layer))));

const snapshot = (
  outbox: typeof Outbox.Service,
  id: Parameters<typeof outbox.deliver>[0]
) =>
  Effect.map(outbox.get(OWNER, id), (entry) => ({
    status: entry.status,
    attempts: entry.attempts,
    sendAt: entry.sendAt.getTime(),
    lastError: entry.lastError,
    providerMessageId: entry.providerMessageId,
  }));

describe("Outbox.deliver", () => {
  it.effect(
    "a job that wakes inside the undo window re-enqueues itself, then sends once at send_at",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const receipt = yield* outbox.enqueue(OWNER, request());
          yield* outbox.deliver(receipt.outboxId);
          const early = yield* snapshot(outbox, receipt.outboxId);
          yield* TestClock.adjust("5 seconds");
          yield* outbox.deliver(receipt.outboxId);

          expect({
            sendAt: receipt.sendAt.getTime(),
            undoUntil: receipt.undoUntil.getTime(),
          }).toEqual({ sendAt: 5000, undoUntil: 5000 });
          expect(early.status).toBe("scheduled");
          expect(
            fakes.recorded.wakes.map(({ delay }) => Duration.toMillis(delay))
          ).toEqual([5000, 5000]);
          expect(yield* snapshot(outbox, receipt.outboxId)).toEqual({
            status: "sent",
            attempts: 1,
            sendAt: 5000,
            lastError: null,
            providerMessageId: "gm-<mmid_1@acme.test>",
          });
          expect(fakes.recorded.accepted.length).toBe(1);
          expect(fakes.recorded.settled).toEqual([
            {
              accountId: ACCOUNT,
              organizationId: "org_1",
              outboxId: receipt.outboxId,
              source: "compose",
              sourceId: "mcmp_1",
              status: "sent",
            },
          ]);
        })
      );
    }
  );

  it.effect(
    "a Transient failure releases with jittered exponential backoff, and the retry sends once",
    () => {
      const fakes = outboxFakes([
        { _tag: "Fail", error: new Transient({ reason: "gmail 503" }) },
      ]);
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          yield* outbox.deliver(outboxId);
          const released = yield* snapshot(outbox, outboxId);
          yield* TestClock.adjust("36 seconds");
          yield* outbox.deliver(outboxId);

          expect(released.status).toBe("scheduled");
          expect(released.attempts).toBe(1);
          expect(released.sendAt).toBeGreaterThanOrEqual(24_000);
          expect(released.sendAt).toBeLessThanOrEqual(36_000);
          expect(
            Duration.toMillis(fakes.recorded.wakes.at(-1)?.delay ?? 0)
          ).toBe(released.sendAt);
          expect((yield* snapshot(outbox, outboxId)).status).toBe("sent");
          expect((yield* snapshot(outbox, outboxId)).attempts).toBe(2);
          expect(fakes.recorded.accepted.length).toBe(1);
        })
      );
    }
  );

  it.effect(
    "eight failed attempts mark the row failed with RetriesExhausted and stop",
    () => {
      const fakes = outboxFakes(
        Array.from({ length: 9 }, () => ({
          _tag: "Fail" as const,
          error: new Transient({ reason: "gmail 503" }),
        }))
      );
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          const statuses: string[] = [];
          for (let attempt = 1; attempt <= 9; attempt += 1) {
            yield* outbox.deliver(outboxId);
            statuses.push((yield* snapshot(outbox, outboxId)).status);
            yield* TestClock.adjust("1 hour");
          }
          const final = yield* snapshot(outbox, outboxId);

          expect(statuses).toEqual([
            ...Array.from({ length: 7 }, () => "scheduled"),
            "failed",
            "failed",
          ]);
          expect({
            attempts: final.attempts,
            lastError: final.lastError,
          }).toEqual({
            attempts: 8,
            lastError: { _tag: "RetriesExhausted", reason: "gmail 503" },
          });
          expect(fakes.recorded.settled.map(({ status }) => status)).toEqual([
            "failed",
          ]);
        })
      );
    }
  );

  it.effect(
    "AuthRevoked fails the row with ReconnectRequired, flags the account, and never retries",
    () => {
      const fakes = outboxFakes([{ _tag: "Fail", error: new AuthRevoked() }]);
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          yield* outbox.deliver(outboxId);
          yield* TestClock.adjust("1 hour");
          yield* outbox.deliver(outboxId);

          expect(yield* snapshot(outbox, outboxId)).toEqual({
            status: "failed",
            attempts: 1,
            sendAt: 0,
            lastError: { _tag: "ReconnectRequired" },
            providerMessageId: null,
          });
          expect(fakes.recorded.signals).toEqual([
            { accountId: ACCOUNT, signal: { _tag: "AuthRevoked" } },
          ]);
          expect(fakes.recorded.wakes.length).toBe(1);
          expect(fakes.recorded.accepted.length).toBe(0);
        })
      );
    }
  );

  it.effect(
    "a send Gmail accepted before the failure is found by Message-ID on attempt 2 and not sent again",
    () => {
      const fakes = outboxFakes([
        {
          _tag: "AcceptThenFail",
          error: new Transient({ reason: "timeout" }),
        },
      ]);
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          yield* outbox.deliver(outboxId);
          yield* TestClock.adjust("1 minute");
          yield* outbox.deliver(outboxId);

          expect(yield* snapshot(outbox, outboxId)).toMatchObject({
            status: "sent",
            attempts: 2,
            providerMessageId: "gm-<mmid_1@acme.test>",
          });
          expect(fakes.recorded.accepted.length).toBe(1);
        })
      );
    }
  );

  it.effect(
    "RateLimited waits at least its retryAfter before the next attempt",
    () => {
      const fakes = outboxFakes([
        {
          _tag: "Fail",
          error: new RateLimited({ retryAfter: Duration.minutes(10) }),
        },
      ]);
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          yield* outbox.deliver(outboxId);

          expect((yield* snapshot(outbox, outboxId)).sendAt).toBe(600_000);
        })
      );
    }
  );
});

describe("Outbox.enqueue", () => {
  it.effect(
    "a source that is already sending refuses the row, which is cancelled before any wake-up",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const refused = yield* Effect.flip(
            outbox.enqueue(OWNER, request(new Date(0), false))
          );
          yield* TestClock.adjust("1 minute");
          const swept = yield* outbox.sweep();

          expect(refused._tag).toBe("SourceBusy");
          expect(swept).toBe(0);
          expect(fakes.recorded.wakes).toEqual([]);
          expect(fakes.recorded.accepted).toEqual([]);
        })
      );
    }
  );

  it.effect(
    "refuses a mailbox that needs reconnecting before writing a row or waking a worker",
    () => {
      const fakes = outboxFakes();
      fakes.control.accountStatus = { _tag: "ReauthRequired" };
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const refused = yield* Effect.flip(outbox.enqueue(OWNER, request()));
          const scheduled = yield* outbox.listScheduled(OWNER);

          expect(refused._tag).toBe("MailboxNeedsReconnect");
          expect(scheduled).toEqual([]);
          expect(fakes.recorded.wakes).toEqual([]);
        })
      );
    }
  );
});

describe("Outbox.cancel", () => {
  it.effect(
    "cancels only a scheduled row, is idempotent, and refuses once sent",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const undone = yield* outbox.enqueue(OWNER, request());
          const kept = yield* outbox.enqueue(OWNER, request());
          const cancelled = yield* outbox.cancel(OWNER, undone.outboxId);
          const again = yield* outbox.cancel(OWNER, undone.outboxId);
          const stranger = yield* Effect.flip(
            outbox.cancel(STRANGER, kept.outboxId)
          );
          yield* TestClock.adjust("5 seconds");
          yield* outbox.deliver(undone.outboxId);
          yield* outbox.deliver(kept.outboxId);
          const late = yield* Effect.flip(outbox.cancel(OWNER, kept.outboxId));

          expect([cancelled.status, again.status]).toEqual([
            "cancelled",
            "cancelled",
          ]);
          expect(stranger._tag).toBe("OutboxNotFound");
          expect(late).toMatchObject({ _tag: "AlreadySent", status: "sent" });
          expect((yield* snapshot(outbox, undone.outboxId)).status).toBe(
            "cancelled"
          );
          expect(fakes.recorded.accepted.length).toBe(1);
          expect(
            fakes.recorded.settled.map(({ outboxId, status }) => [
              outboxId === undone.outboxId ? "undone" : "kept",
              status,
            ])
          ).toEqual([
            ["undone", "cancelled"],
            ["kept", "sent"],
          ]);
        })
      );
    }
  );
});

describe("Outbox.sweep", () => {
  it.effect("re-enqueues due rows with no delay", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        const due = yield* outbox.enqueue(OWNER, request());
        yield* outbox.enqueue(OWNER, request(new Date(60_000)));
        yield* TestClock.adjust("6 seconds");
        const swept = yield* outbox.sweep();

        expect(swept).toBe(1);
        expect(fakes.recorded.wakes.at(-1)).toEqual({
          outboxId: due.outboxId,
          delay: Duration.zero,
        });
      })
    );
  });
});

describe("Outbox settle recovery", () => {
  it.effect(
    "a crash between the sent write and settle is replayed once by the sweep after the grace period",
    () => {
      const fakes = outboxFakes();
      fakes.control.settleCrashes = 1;
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(0))
          );
          const crashed = yield* Effect.exit(outbox.deliver(outboxId));
          yield* TestClock.adjust("30 seconds");
          yield* outbox.sweep();
          const withinGrace = fakes.recorded.settled.length;
          yield* TestClock.adjust("31 seconds");
          yield* outbox.sweep();
          yield* outbox.sweep();

          expect(crashed._tag).toBe("Failure");
          expect((yield* snapshot(outbox, outboxId)).status).toBe("sent");
          expect(withinGrace).toBe(0);
          expect(
            fakes.recorded.settled.map(({ status, sourceId }) => [
              sourceId,
              status,
            ])
          ).toEqual([["mcmp_1", "sent"]]);
          expect((yield* outbox.get(OWNER, outboxId)).settledAt).toEqual(
            new Date(61_000)
          );
        })
      );
    }
  );
});

describe("Outbox undo window", () => {
  it.effect(
    "MAIL_UNDO_SECONDS sets the undo window and defaults to 5 seconds",
    () =>
      Effect.gen(function* () {
        const undoFor = (env: Record<string, string>) => {
          const fakes = outboxFakes(
            [],
            OutboxConfigLive.pipe(
              Layer.provide(
                Layer.setConfigProvider(
                  ConfigProvider.fromMap(new Map(Object.entries(env)))
                )
              ),
              Layer.orDie
            )
          );
          return withOutbox(
            fakes,
            Effect.flatMap(Outbox, (outbox) => outbox.enqueue(OWNER, request()))
          ).pipe(
            Effect.map((receipt) => receipt.undoUntil.getTime()),
            Effect.orDie
          );
        };

        expect(yield* undoFor({})).toBe(5000);
        expect(yield* undoFor({ MAIL_UNDO_SECONDS: "12" })).toBe(12_000);
      })
  );
});

const HOUR = 3_600_000;

describe("Outbox send later", () => {
  it.effect(
    "a send three hours out hops through the queue in 15 minute delays and sends at send_at, not before",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const receipt = yield* outbox.enqueue(
            OWNER,
            request(new Date(3 * HOUR))
          );
          const hops: { at: number; status: string }[] = [];
          while (fakes.recorded.accepted.length === 0 && hops.length < 20) {
            const requested = fakes.recorded.wakes.at(-1)?.delay ?? 0;
            yield* TestClock.adjust(
              Duration.seconds(delaySeconds(Duration.toSeconds(requested)))
            );
            yield* outbox.deliver(receipt.outboxId);
            hops.push({
              at: yield* Clock.currentTimeMillis,
              status: (yield* snapshot(outbox, receipt.outboxId)).status,
            });
          }

          expect(receipt.undoUntil.getTime()).toBe(5000);
          expect(hops.map(({ at }) => at / 60_000)).toEqual([
            15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180,
          ]);
          expect(hops.map(({ status }) => status)).toEqual([
            ...Array.from({ length: 11 }, () => "scheduled"),
            "sent",
          ]);
          expect(
            fakes.recorded.wakes.map(({ delay }) => Duration.toMinutes(delay))
          ).toEqual([180, 165, 150, 135, 120, 105, 90, 75, 60, 45, 30, 15]);
          expect(fakes.recorded.accepted.length).toBe(1);
        })
      );
    }
  );

  it.effect("refuses a send time in the past or more than a year out", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        yield* TestClock.adjust("1 hour");
        const past = yield* Effect.flip(
          outbox.enqueue(OWNER, request(new Date(HOUR - 1)))
        );
        const tooFar = yield* Effect.flip(
          outbox.enqueue(OWNER, request(new Date(HOUR + 366 * 24 * HOUR)))
        );
        const yearOut = yield* outbox.enqueue(
          OWNER,
          request(new Date(HOUR + 365 * 24 * HOUR))
        );

        expect([past, tooFar]).toMatchObject([
          { _tag: "InvalidSendTime", reason: "past" },
          { _tag: "InvalidSendTime", reason: "tooFar" },
        ]);
        expect(yearOut.sendAt.getTime()).toBe(HOUR + 365 * 24 * HOUR);
        expect(
          (yield* outbox.listScheduled(OWNER)).map(({ id }) => id)
        ).toEqual([yearOut.outboxId]);
      })
    );
  });
});

describe("Outbox.reschedule", () => {
  it.effect(
    "moves a scheduled send, wakes at the new time, and refuses strangers, past times, and sent rows",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(3 * HOUR))
          );
          const moved = yield* outbox.reschedule(
            OWNER,
            outboxId,
            new Date(HOUR)
          );
          const stranger = yield* Effect.flip(
            outbox.reschedule(STRANGER, outboxId, new Date(2 * HOUR))
          );
          const past = yield* Effect.flip(
            outbox.reschedule(OWNER, outboxId, new Date(-1))
          );
          yield* TestClock.adjust("1 hour");
          yield* outbox.deliver(outboxId);
          const late = yield* Effect.flip(
            outbox.reschedule(OWNER, outboxId, new Date(5 * HOUR))
          );

          expect({ status: moved.status, sendAt: moved.sendAt }).toEqual({
            status: "scheduled",
            sendAt: new Date(HOUR),
          });
          expect(
            fakes.recorded.wakes.map(({ delay }) => Duration.toMinutes(delay))
          ).toEqual([180, 60]);
          expect(stranger._tag).toBe("OutboxNotFound");
          expect(past).toMatchObject({
            _tag: "InvalidSendTime",
            reason: "past",
          });
          expect(late).toMatchObject({ _tag: "AlreadySent", status: "sent" });
          expect(yield* snapshot(outbox, outboxId)).toMatchObject({
            status: "sent",
            sendAt: HOUR,
          });
        })
      );
    }
  );
});

describe("Outbox.sendNow", () => {
  it.effect(
    "moves a scheduled send to now, wakes with no delay, and refuses strangers and sent rows",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(3 * HOUR))
          );
          const stranger = yield* Effect.flip(
            outbox.sendNow(STRANGER, outboxId)
          );
          const moved = yield* outbox.sendNow(OWNER, outboxId);
          yield* outbox.deliver(outboxId);
          const late = yield* Effect.flip(outbox.sendNow(OWNER, outboxId));

          expect(stranger._tag).toBe("OutboxNotFound");
          expect({ status: moved.status, sendAt: moved.sendAt }).toEqual({
            status: "scheduled",
            sendAt: new Date(0),
          });
          expect(
            fakes.recorded.wakes.map(({ delay }) => Duration.toMinutes(delay))
          ).toEqual([180, 0]);
          expect(late).toMatchObject({ _tag: "AlreadySent", status: "sent" });
        })
      );
    }
  );
});

describe("Outbox delivery recheck", () => {
  it.effect(
    "a scheduled send is checked again at delivery and held, unsent, when it no longer passes",
    () => {
      const fakes = outboxFakes();
      fakes.control.held = Option.some("ownerReplied");
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(3 * HOUR))
          );
          yield* TestClock.adjust("3 hours");
          yield* outbox.deliver(outboxId);

          expect(yield* snapshot(outbox, outboxId)).toMatchObject({
            status: "failed",
            lastError: { _tag: "Held", reason: "ownerReplied" },
            providerMessageId: null,
          });
          expect(fakes.recorded.rechecked).toEqual([outboxId]);
          expect(fakes.recorded.accepted).toEqual([]);
          expect(fakes.recorded.settled.map(({ status }) => status)).toEqual([
            "failed",
          ]);
        })
      );
    }
  );

  it.effect("a scheduled send that still passes goes out", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        const { outboxId } = yield* outbox.enqueue(
          OWNER,
          request(new Date(3 * HOUR))
        );
        yield* TestClock.adjust("3 hours");
        yield* outbox.deliver(outboxId);

        expect((yield* snapshot(outbox, outboxId)).status).toBe("sent");
        expect(fakes.recorded.rechecked).toEqual([outboxId]);
      })
    );
  });

  it.effect(
    "a send leaving at the end of its undo window was just checked and is not checked again",
    () => {
      const fakes = outboxFakes();
      fakes.control.held = Option.some("sendBlocked");
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(OWNER, request());
          yield* TestClock.adjust("5 seconds");
          yield* outbox.deliver(outboxId);

          expect((yield* snapshot(outbox, outboxId)).status).toBe("sent");
          expect(fakes.recorded.rechecked).toEqual([]);
        })
      );
    }
  );

  it.effect(
    "an undo-window send that is delivered late is checked again",
    () => {
      const fakes = outboxFakes();
      fakes.control.held = Option.some("sendBlocked");
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(OWNER, request());
          yield* TestClock.adjust("10 minutes");
          yield* outbox.deliver(outboxId);

          expect(yield* snapshot(outbox, outboxId)).toMatchObject({
            status: "failed",
            lastError: { _tag: "Held", reason: "sendBlocked" },
          });
          expect(fakes.recorded.accepted).toEqual([]);
        })
      );
    }
  );

  it.effect(
    "a retry after a failed attempt is not checked again, so a send Gmail may have taken is never held",
    () => {
      const fakes = outboxFakes([
        { _tag: "Fail", error: new Transient({ reason: "gmail 503" }) },
      ]);
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const { outboxId } = yield* outbox.enqueue(
            OWNER,
            request(new Date(3 * HOUR))
          );
          yield* TestClock.adjust("3 hours");
          yield* outbox.deliver(outboxId);
          fakes.control.held = Option.some("ownerReplied");
          yield* TestClock.adjust("1 minute");
          yield* outbox.deliver(outboxId);

          expect((yield* snapshot(outbox, outboxId)).status).toBe("sent");
          expect(fakes.recorded.rechecked).toEqual([outboxId]);
        })
      );
    }
  );
});
