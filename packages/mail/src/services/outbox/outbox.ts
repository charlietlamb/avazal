import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import {
  OutboxId,
  type OutboxSource,
  type SendAccepted,
} from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import {
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Order,
} from "effect";
import {
  type AttachmentRejection,
  AttachmentUnavailable,
  overLimit,
} from "../../domain/attachment";
import type { OutgoingEmail } from "../../domain/mime/outgoing";
import {
  AlreadySent,
  InvalidSendTime,
  MailboxNeedsReconnect,
  type OutboxEntry,
  OutboxNotFound,
  SourceBusy,
  sendTimeProblem,
} from "../../domain/outbox/outbox";
import { MailAccounts } from "../../repositories/accounts/mail-accounts";
import { OutboxRepository } from "../../repositories/outbox/outbox";
import { AttachmentStore } from "../attachments/attachment-store";
import { OutboxConfig } from "./outbox-config";
import { makeDelivery } from "./outbox-delivery";
import { OutboxQueue } from "./outbox-queue";
import { makeSettle } from "./outbox-settle";

export interface OutboxRequest {
  readonly accountId: MailAccountId;
  readonly acknowledged: readonly Acknowledgement[];
  readonly attach: (outboxId: OutboxId) => Effect.Effect<boolean>;
  readonly email: OutgoingEmail;
  readonly sendAt?: Date;
  readonly source: OutboxSource;
  readonly sourceId: string;
}

export interface OutboxShape {
  readonly cancel: (
    actor: Session,
    id: OutboxId
  ) => Effect.Effect<OutboxEntry, OutboxNotFound | AlreadySent>;
  readonly deliver: (id: OutboxId) => Effect.Effect<void>;
  readonly enqueue: (
    actor: Session,
    request: OutboxRequest
  ) => Effect.Effect<
    SendAccepted,
    SourceBusy | MailboxNeedsReconnect | InvalidSendTime | AttachmentRejection
  >;
  readonly get: (
    actor: Session,
    id: OutboxId
  ) => Effect.Effect<OutboxEntry, OutboxNotFound>;
  readonly listScheduled: (
    actor: Session
  ) => Effect.Effect<readonly OutboxEntry[]>;
  readonly reschedule: (
    actor: Session,
    id: OutboxId,
    sendAt: Date
  ) => Effect.Effect<
    OutboxEntry,
    OutboxNotFound | AlreadySent | InvalidSendTime
  >;
  readonly sendNow: (
    actor: Session,
    id: OutboxId
  ) => Effect.Effect<OutboxEntry, OutboxNotFound | AlreadySent>;
  readonly sweep: () => Effect.Effect<number>;
}

export class Outbox extends Context.Tag("@avazal/mail/Outbox")<
  Outbox,
  OutboxShape
>() {}

const newOutboxId = makeBrandedId(OutboxId, "mout");
const earlier = Order.min(Order.Date);

const checkSendAt = (sendAt: Date, now: Date) =>
  Option.match(sendTimeProblem(sendAt, now), {
    onNone: () => Effect.void,
    onSome: (reason) => Effect.fail(new InvalidSendTime({ reason })),
  });

const until = (sendAt: Date, now: Date) =>
  Duration.millis(sendAt.getTime() - now.getTime());

const ownedBy = (actor: Session) => (entry: OutboxEntry) =>
  entry.organizationId === actor.organizationId &&
  entry.userId === actor.userId;

const HEAD_CONCURRENCY = 4;

const make = Effect.gen(function* () {
  const repository = yield* OutboxRepository;
  const accounts = yield* MailAccounts;
  const queue = yield* OutboxQueue;
  const settle = yield* makeSettle;
  const config = yield* OutboxConfig;
  const delivery = yield* makeDelivery;
  const store = yield* AttachmentStore;

  const verifyAttachments = (actor: Session, email: OutgoingEmail) =>
    Effect.gen(function* () {
      const tooLarge = overLimit(email.attachments);
      if (Option.isSome(tooLarge)) {
        return yield* tooLarge.value;
      }
      yield* Effect.forEach(
        email.attachments,
        (attachment) =>
          store.head(actor, attachment.key).pipe(
            Effect.map(Option.exists(({ size }) => size === attachment.size)),
            Effect.catchTag("ForeignAttachment", () => Effect.succeed(false)),
            Effect.flatMap((available) =>
              available
                ? Effect.void
                : new AttachmentUnavailable({ filename: attachment.filename })
            )
          ),
        { concurrency: HEAD_CONCURRENCY, discard: true }
      );
    });

  const wake = (id: OutboxId, delay: Duration.Duration) =>
    queue
      .deliverAfter(id, delay)
      .pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("outbox wake-up not queued").pipe(
            Effect.annotateLogs({ outboxId: id, reason: error.reason })
          )
        )
      );

  const owned = (actor: Session, id: OutboxId) =>
    Effect.flatMap(repository.get(id), (entry) =>
      Effect.mapError(
        Option.filter(entry, ownedBy(actor)),
        () => new OutboxNotFound()
      )
    );

  const enqueue = Effect.fn("Outbox.enqueue")(
    function* (actor: Session, request: OutboxRequest) {
      const account = yield* accounts.status(request.accountId);
      if (account?._tag === "ReauthRequired") {
        return yield* new MailboxNeedsReconnect();
      }
      yield* verifyAttachments(actor, request.email);
      const now = yield* DateTime.nowAsDate;
      if (request.sendAt !== undefined) {
        yield* checkSendAt(request.sendAt, now);
      }
      const undoUntil = new Date(
        now.getTime() + Duration.toMillis(config.undo)
      );
      const sendAt = request.sendAt ?? undoUntil;
      const entry = yield* repository.insert({
        id: yield* newOutboxId,
        organizationId: actor.organizationId,
        userId: actor.userId,
        accountId: request.accountId,
        acknowledged: request.acknowledged,
        source: request.source,
        sourceId: request.sourceId,
        message: request.email,
        sendAt,
        now,
      });
      if (!(yield* request.attach(entry.id))) {
        const refused = yield* repository.cancel(actor, entry.id, now);
        if (Option.isSome(refused)) {
          yield* settle(refused.value);
        }
        return yield* new SourceBusy();
      }
      yield* wake(entry.id, until(sendAt, now));
      yield* Effect.logInfo("send enqueued").pipe(
        Effect.annotateLogs({ outboxId: entry.id })
      );
      return {
        outboxId: entry.id,
        sendAt,
        undoUntil: earlier(undoUntil, sendAt),
      };
    },
    (effect, actor, request) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        accountId: request.accountId,
      })
  );

  const cancel = Effect.fn("Outbox.cancel")(
    function* (actor: Session, id: OutboxId) {
      const cancelled = yield* repository.cancel(
        actor,
        id,
        yield* DateTime.nowAsDate
      );
      if (Option.isSome(cancelled)) {
        yield* settle(cancelled.value);
        return cancelled.value;
      }
      const current = yield* owned(actor, id);
      if (current.status === "cancelled") {
        return current;
      }
      return yield* new AlreadySent({ status: current.status });
    },
    (effect, actor, id) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        outboxId: id,
      })
  );

  const reschedule = Effect.fn("Outbox.reschedule")(
    function* (actor: Session, id: OutboxId, sendAt: Date) {
      const now = yield* DateTime.nowAsDate;
      yield* checkSendAt(sendAt, now);
      const moved = yield* repository.reschedule(actor, id, sendAt, now);
      if (Option.isNone(moved)) {
        const current = yield* owned(actor, id);
        return yield* new AlreadySent({ status: current.status });
      }
      yield* wake(id, until(sendAt, now));
      yield* Effect.logInfo("send rescheduled");
      return moved.value;
    },
    (effect, actor, id) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        outboxId: id,
      })
  );

  const sendNow = Effect.fn("Outbox.sendNow")(
    function* (actor: Session, id: OutboxId) {
      const now = yield* DateTime.nowAsDate;
      const moved = yield* repository.reschedule(actor, id, now, now);
      if (Option.isNone(moved)) {
        const current = yield* owned(actor, id);
        return yield* new AlreadySent({ status: current.status });
      }
      yield* wake(id, Duration.zero);
      yield* Effect.logInfo("send moved to now");
      return moved.value;
    },
    (effect, actor, id) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        outboxId: id,
      })
  );

  const get = Effect.fn("Outbox.get")(
    (actor: Session, id: OutboxId) => owned(actor, id),
    (effect, actor, id) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        outboxId: id,
      })
  );

  const listScheduled = Effect.fn("Outbox.listScheduled")(
    (actor: Session) => repository.listScheduled(actor),
    (effect, actor) =>
      Effect.annotateLogs(effect, { organizationId: actor.organizationId })
  );

  const deliver = Effect.fn("Outbox.deliver")(
    function* (id: OutboxId) {
      const next = yield* delivery.attempt(id);
      if (Option.isSome(next)) {
        yield* wake(id, next.value);
      }
    },
    (effect, id) => Effect.annotateLogs(effect, { outboxId: id })
  );

  const sweep = Effect.fn("Outbox.sweep")(function* () {
    const now = yield* DateTime.nowAsDate;
    const due = yield* repository.due(
      now,
      new Date(now.getTime() - Duration.toMillis(config.lease)),
      config.sweepLimit
    );
    yield* Effect.forEach(due, (id) => wake(id, Duration.zero), {
      discard: true,
    });
    const unsettled = yield* repository.unsettled(
      new Date(now.getTime() - Duration.toMillis(config.settleGrace)),
      config.sweepLimit
    );
    yield* Effect.forEach(unsettled, settle, { discard: true });
    yield* Effect.logInfo("outbox sweep enqueued").pipe(
      Effect.annotateLogs({ due: due.length, resettled: unsettled.length })
    );
    return due.length;
  });

  return Outbox.of({
    enqueue,
    cancel,
    get,
    listScheduled,
    reschedule,
    sendNow,
    deliver,
    sweep,
  });
});

export const OutboxLive = Layer.effect(Outbox, make);
