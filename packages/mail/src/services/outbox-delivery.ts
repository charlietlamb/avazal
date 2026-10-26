import type { OutboxId, SendFailure } from "@avazal/schema/outbox";
import {
  Array as Arr,
  Chunk,
  Clock,
  Duration,
  Effect,
  Match,
  Option,
  Schedule,
} from "effect";
import type { ProviderError } from "../domain/errors";
import { needsRecheck, type OutboxEntry } from "../domain/outbox";
import type { OutgoingEmail } from "../domain/outgoing";
import { MailProvider } from "../ports/mail-provider";
import { OutboxSources } from "../ports/outbox-sources";
import { MailAccounts } from "../repositories/mail-accounts";
import { type Lease, OutboxRepository } from "../repositories/outbox";
import { AttachmentStore } from "./attachment-store";
import { OutboxConfig } from "./outbox-config";
import { makeSettle } from "./outbox-settle";

type SendError = Exclude<ProviderError, { readonly _tag: "CursorExpired" }>;

const describe = Match.type<SendError>().pipe(
  Match.tagsExhaustive({
    RateLimited: () => "rate limited",
    Transient: ({ reason }) => reason,
    ProviderUnavailable: ({ provider }) => `${provider} unavailable`,
    AuthRevoked: () => "auth revoked",
  })
);

const ATTACHMENT_CONCURRENCY = 4;

const retryFloor = Match.type<SendError>().pipe(
  Match.tag("RateLimited", ({ retryAfter }) => retryAfter),
  Match.orElse(() => Duration.zero)
);

export const makeDelivery = Effect.gen(function* () {
  const repository = yield* OutboxRepository;
  const settleEntry = yield* makeSettle;
  const provider = yield* MailProvider;
  const accounts = yield* MailAccounts;
  const config = yield* OutboxConfig;
  const store = yield* AttachmentStore;
  const sources = yield* OutboxSources;
  const backoff = Schedule.exponential(config.retryBase).pipe(
    Schedule.jittered,
    Schedule.delays
  );

  const backoffFor = (attempts: number, now: Date) =>
    Schedule.run(backoff, now.getTime(), Arr.range(1, attempts)).pipe(
      Effect.map((delays) =>
        Duration.millis(
          Math.ceil(
            Duration.toMillis(
              Option.getOrElse(Chunk.last(delays), () => config.retryBase)
            )
          )
        )
      )
    );

  const settle = (written: Option.Option<OutboxEntry>) =>
    Option.match(written, {
      onNone: () => Effect.logWarning("outbox lease lost"),
      onSome: settleEntry,
    });

  const fail = (lease: Lease, failure: SendFailure, now: Date) =>
    Effect.flatMap(repository.fail(lease, failure, now), settle);

  const retry = (
    entry: OutboxEntry,
    lease: Lease,
    error: SendError,
    now: Date
  ) =>
    Effect.gen(function* () {
      if (entry.attempts >= config.maxAttempts) {
        yield* fail(
          lease,
          { _tag: "RetriesExhausted", reason: describe(error) },
          now
        );
        return Option.none();
      }
      const delay = Duration.max(
        yield* backoffFor(entry.attempts, now),
        retryFloor(error)
      );
      const released = yield* repository.release(
        lease,
        new Date(now.getTime() + Duration.toMillis(delay)),
        now
      );
      yield* Effect.logWarning("send failed, retrying").pipe(
        Effect.annotateLogs({
          attempts: entry.attempts,
          error: error._tag,
          reason: describe(error),
          delayMillis: Duration.toMillis(delay),
        })
      );
      return Option.as(released, delay);
    });

  const resolved = (email: OutgoingEmail) =>
    Effect.map(
      Effect.forEach(
        email.attachments,
        (attachment) =>
          Effect.map(store.get(attachment.key), (bytes) => ({
            ...attachment,
            bytes,
          })),
        { concurrency: ATTACHMENT_CONCURRENCY }
      ),
      (attachments) => ({ ...email, attachments })
    );

  const send = (entry: OutboxEntry) => {
    const mailbox = provider.mailbox(entry.accountId, "realtime");
    const accepted =
      entry.attempts > 1
        ? mailbox.findByMessageId(entry.message.messageId)
        : Effect.succeedNone;
    return Effect.flatMap(accepted, (found) =>
      Option.match(found, {
        onSome: Effect.succeed,
        onNone: () => Effect.flatMap(resolved(entry.message), mailbox.send),
      })
    );
  };

  const sendClaimed = (entry: OutboxEntry, lease: Lease) =>
    Effect.gen(function* () {
      const outcome = yield* Effect.either(send(entry));
      const now = new Date(yield* Clock.currentTimeMillis);
      if (outcome._tag === "Right") {
        yield* Effect.flatMap(
          repository.finish(lease, outcome.right, now),
          settle
        );
        return Option.none<Duration.Duration>();
      }
      if (outcome.left._tag === "AttachmentMissing") {
        yield* fail(
          lease,
          { _tag: "Rejected", reason: "An attachment is no longer available" },
          now
        );
        return Option.none<Duration.Duration>();
      }
      if (outcome.left._tag === "AuthRevoked") {
        yield* accounts.applySignal(
          entry.accountId,
          { _tag: "AuthRevoked" },
          now
        );
        yield* fail(lease, { _tag: "ReconnectRequired" }, now);
        return Option.none<Duration.Duration>();
      }
      return yield* retry(entry, lease, outcome.left, now);
    }).pipe(
      Effect.annotateLogs({
        organizationId: entry.organizationId,
        accountId: entry.accountId,
      })
    );

  const remaining = (id: OutboxId, now: Date) =>
    Effect.map(repository.get(id), (entry) =>
      Option.flatMap(entry, ({ status, sendAt }) =>
        status === "scheduled" && sendAt > now
          ? Option.some(Duration.millis(sendAt.getTime() - now.getTime()))
          : Option.none()
      )
    );

  const heldReason = (entry: OutboxEntry, now: Date) =>
    needsRecheck(entry, now, config)
      ? sources.heldReason(entry)
      : Effect.succeedNone;

  const attempt = (id: OutboxId) =>
    Effect.gen(function* () {
      const now = new Date(yield* Clock.currentTimeMillis);
      const claimed = yield* repository.claim(
        id,
        now,
        new Date(now.getTime() - Duration.toMillis(config.lease))
      );
      if (Option.isNone(claimed)) {
        return yield* remaining(id, now);
      }
      const entry = claimed.value;
      const lease = { id, accountId: entry.accountId, claimedAt: now };
      const held = yield* heldReason(entry, now);
      if (Option.isSome(held)) {
        yield* Effect.logWarning("send held for review").pipe(
          Effect.annotateLogs({ reason: held.value })
        );
        yield* fail(lease, { _tag: "Held", reason: held.value }, now);
        return Option.none<Duration.Duration>();
      }
      return yield* sendClaimed(entry, lease);
    });

  return { attempt };
});
