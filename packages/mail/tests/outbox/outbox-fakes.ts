import { CryptoMemoryLive } from "@avazal/crypto/layers";
import type {
  MailAccountId,
  MailAccountStatus,
} from "@avazal/schema/mail/events";
import type {
  HeldReason,
  OutboxId,
  SendFailure,
} from "@avazal/schema/mail/sending/outbox";
import { Duration, Effect, Layer, Option, Ref } from "effect";
import type { AccountSignal } from "../../src/domain/account";
import type { MessageId, ResolvedEmail } from "../../src/domain/mime/outgoing";
import type { OutboxEntry } from "../../src/domain/outbox/outbox";
import {
  MailProvider,
  type ProviderAttachment,
  type ProviderError,
  type ProviderMailbox,
  type SentMessage,
} from "../../src/ports/mail-provider";
import { OutboxSources, type Settlement } from "../../src/ports/outbox-sources";
import { MailAccounts } from "../../src/repositories/accounts/mail-accounts";
import {
  type Lease,
  OutboxRepository,
  type OutboxRepositoryShape,
} from "../../src/repositories/outbox/outbox";
import { AttachmentStoreMemory } from "../../src/services/attachments/attachment-store-memory";
import { OutboxConfig } from "../../src/services/outbox/outbox-config";
import { OutboxQueue } from "../../src/services/outbox/outbox-queue";

type SendStep =
  | { readonly _tag: "Accept" }
  | { readonly _tag: "AcceptThenFail"; readonly error: ProviderError }
  | { readonly _tag: "Fail"; readonly error: ProviderError };

export interface Recorded {
  readonly accepted: ResolvedEmail[];
  readonly rechecked: OutboxId[];
  readonly settled: Settlement[];
  readonly signals: { accountId: MailAccountId; signal: AccountSignal }[];
  readonly wakes: { outboxId: OutboxId; delay: Duration.Duration }[];
}

const dieUnused = () => Effect.die("not used by the outbox");

const memoryRepository = (
  rows: Ref.Ref<ReadonlyMap<OutboxId, OutboxEntry>>
): OutboxRepositoryShape => {
  const write = (
    id: OutboxId,
    allowed: (entry: OutboxEntry) => boolean,
    change: (entry: OutboxEntry) => Partial<OutboxEntry>,
    now: Date
  ) =>
    Ref.modify(rows, (current) => {
      const entry = current.get(id);
      if (entry === undefined || !allowed(entry)) {
        return [Option.none(), current];
      }
      const next = { ...entry, ...change(entry), updatedAt: now };
      return [Option.some(next), new Map(current).set(id, next)];
    });
  const held = (lease: Lease) => (entry: OutboxEntry) =>
    entry.status === "sending" &&
    entry.claimedAt?.getTime() === lease.claimedAt.getTime();
  const claimable = (now: Date, expiredBefore: Date) => (entry: OutboxEntry) =>
    (entry.status === "scheduled" && entry.sendAt <= now) ||
    (entry.status === "sending" &&
      entry.claimedAt !== null &&
      entry.claimedAt < expiredBefore);

  return {
    insert: (entry) => {
      const stored: OutboxEntry = {
        id: entry.id,
        organizationId: entry.organizationId,
        userId: entry.userId,
        accountId: entry.accountId,
        source: entry.source,
        sourceId: entry.sourceId,
        message: entry.message,
        acknowledged: entry.acknowledged,
        status: "scheduled",
        sendAt: entry.sendAt,
        attempts: 0,
        claimedAt: null,
        lastError: null,
        providerMessageId: null,
        providerThreadId: null,
        settledAt: null,
        createdAt: entry.now,
        updatedAt: entry.now,
      };
      return Effect.as(
        Ref.update(rows, (current) => new Map(current).set(entry.id, stored)),
        stored
      );
    },
    claim: (id, now, expiredBefore) =>
      write(
        id,
        claimable(now, expiredBefore),
        (entry) => ({
          status: "sending",
          attempts: entry.attempts + 1,
          claimedAt: now,
        }),
        now
      ),
    cancel: (owner, id, now) =>
      write(
        id,
        (entry) =>
          entry.status === "scheduled" &&
          entry.organizationId === owner.organizationId &&
          entry.userId === owner.userId,
        () => ({ status: "cancelled" }),
        now
      ),
    finish: (lease, sent, now) =>
      write(
        lease.id,
        held(lease),
        () => ({
          status: "sent",
          claimedAt: null,
          providerMessageId: sent.providerMessageId,
          providerThreadId: sent.providerThreadId,
        }),
        now
      ),
    fail: (lease, failure: SendFailure, now) =>
      write(
        lease.id,
        held(lease),
        () => ({ status: "failed", claimedAt: null, lastError: failure }),
        now
      ),
    release: (lease, sendAt, now) =>
      write(
        lease.id,
        held(lease),
        () => ({ status: "scheduled", claimedAt: null, sendAt }),
        now
      ),
    reschedule: (owner, id, sendAt, now) =>
      write(
        id,
        (entry) =>
          entry.status === "scheduled" &&
          entry.organizationId === owner.organizationId &&
          entry.userId === owner.userId,
        () => ({ sendAt }),
        now
      ),
    findSent: (owner, providerMessageId) =>
      Effect.map(Ref.get(rows), (current) =>
        Option.fromNullable(
          [...current.values()].find(
            (entry) =>
              entry.status === "sent" &&
              entry.providerMessageId === providerMessageId &&
              entry.organizationId === owner.organizationId &&
              entry.userId === owner.userId
          )
        )
      ),
    get: (id) =>
      Effect.map(Ref.get(rows), (current) =>
        Option.fromNullable(current.get(id))
      ),
    firstCreatedAt: (accountId) =>
      Effect.map(Ref.get(rows), (current) =>
        Option.fromNullable(
          [...current.values()]
            .filter((entry) => entry.accountId === accountId)
            .map((entry) => entry.createdAt)
            .sort((left, right) => left.getTime() - right.getTime())[0]
        )
      ),
    liveSince: (accountId, since) =>
      Effect.map(Ref.get(rows), (current) =>
        [...current.values()].filter(
          (entry) =>
            entry.accountId === accountId &&
            ["scheduled", "sending", "sent"].includes(entry.status) &&
            entry.sendAt >= since
        )
      ),
    byMessageId: (messageId) =>
      Effect.map(Ref.get(rows), (current) =>
        Option.fromNullable(
          [...current.values()].find(
            (entry) => entry.message.messageId === messageId
          )
        )
      ),
    listScheduled: (owner) =>
      Effect.map(Ref.get(rows), (current) =>
        [...current.values()].filter(
          (entry) =>
            entry.status === "scheduled" &&
            entry.organizationId === owner.organizationId &&
            entry.userId === owner.userId
        )
      ),
    markSettled: (id, now) =>
      Ref.update(rows, (current) => {
        const entry = current.get(id);
        return entry === undefined || entry.settledAt !== null
          ? current
          : new Map(current).set(id, { ...entry, settledAt: now });
      }),
    unsettled: (updatedBefore, limit) =>
      Effect.map(Ref.get(rows), (current) =>
        [...current.values()]
          .filter(
            (entry) =>
              entry.settledAt === null &&
              ["sent", "failed", "cancelled"].includes(entry.status) &&
              entry.updatedAt < updatedBefore
          )
          .slice(0, limit)
      ),
    due: (now, expiredBefore, limit) =>
      Effect.map(Ref.get(rows), (current) =>
        [...current.values()]
          .filter(claimable(now, expiredBefore))
          .slice(0, limit)
          .map((entry) => entry.id)
      ),
  };
};

const sentFor = (email: ResolvedEmail): SentMessage => ({
  providerMessageId: `gm-${email.messageId}`,
  providerThreadId: "gm-thread",
});

const scriptedMailbox = (
  script: SendStep[],
  recorded: Recorded,
  files: () => readonly ProviderAttachment[]
): ProviderMailbox => ({
  send: (email) =>
    Effect.suspend(() => {
      const step = script.shift() ?? { _tag: "Accept" };
      if (step._tag !== "Fail") {
        recorded.accepted.push(email);
      }
      return step._tag === "Accept"
        ? Effect.succeed(sentFor(email))
        : Effect.fail(step.error);
    }),
  findByMessageId: (messageId: MessageId) =>
    Effect.sync(() =>
      Option.map(
        Option.fromNullable(
          recorded.accepted.find((email) => email.messageId === messageId)
        ),
        sentFor
      )
    ),
  ensureWatch: dieUnused,
  fetchAttachment: dieUnused,
  fetchAttachments: () => Effect.sync(files),
  fetchBodies: dieUnused,
  fetchMessages: dieUnused,
  listPage: dieUnused,
  modify: dieUnused,
  profile: dieUnused,
  pullChanges: dieUnused,
  revokeAccess: dieUnused,
  sendAs: dieUnused,
  stopWatch: dieUnused,
});

const TEST_CONFIG = {
  undo: Duration.seconds(5),
  retryBase: Duration.seconds(30),
  lease: Duration.minutes(2),
  maxAttempts: 8,
  recheckAfter: Duration.minutes(1),
  sweepLimit: 500,
  settleGrace: Duration.minutes(1),
};

export const outboxFakes = (
  script: SendStep[] = [],
  config: Layer.Layer<OutboxConfig> = Layer.succeed(OutboxConfig, TEST_CONFIG)
) => {
  const control: {
    accountStatus: MailAccountStatus;
    held: Option.Option<HeldReason>;
    providerFiles: readonly ProviderAttachment[];
    settleCrashes: number;
  } = {
    accountStatus: { _tag: "Live" },
    held: Option.none(),
    providerFiles: [],
    settleCrashes: 0,
  };
  const recorded: Recorded = {
    accepted: [],
    rechecked: [],
    settled: [],
    signals: [],
    wakes: [],
  };
  const layer = Layer.mergeAll(
    Layer.effect(
      OutboxRepository,
      Effect.map(
        Ref.make<ReadonlyMap<OutboxId, OutboxEntry>>(new Map()),
        (rows) => OutboxRepository.of(memoryRepository(rows))
      )
    ),
    Layer.succeed(
      MailProvider,
      MailProvider.of({
        mailbox: () =>
          scriptedMailbox(script, recorded, () => control.providerFiles),
      })
    ),
    Layer.succeed(
      OutboxQueue,
      OutboxQueue.of({
        deliverAfter: (outboxId, delay) =>
          Effect.sync(() => {
            recorded.wakes.push({ outboxId, delay });
          }),
        consume: () => Effect.never,
      })
    ),
    Layer.succeed(
      OutboxSources,
      OutboxSources.of({
        heldReason: (entry) =>
          Effect.sync(() => {
            recorded.rechecked.push(entry.id);
            return control.held;
          }),
        settled: (settlement) =>
          Effect.suspend(() => {
            if (control.settleCrashes > 0) {
              control.settleCrashes -= 1;
              return Effect.die("process killed while settling");
            }
            recorded.settled.push(settlement);
            return Effect.void;
          }),
      })
    ),
    Layer.succeed(
      MailAccounts,
      MailAccounts.of({
        applySignal: (accountId, signal) =>
          Effect.as(
            Effect.sync(() => recorded.signals.push({ accountId, signal })),
            undefined
          ),
        clearTokenFailures: dieUnused,
        create: dieUnused,
        remove: dieUnused,
        findByAuthAccount: dieUnused,
        pendingPermission: dieUnused,
        recordGrant: dieUnused,
        recordTokenFailure: dieUnused,
        requestPermission: dieUnused,
        sendingMailboxes: dieUnused,
        status: () => Effect.sync(() => control.accountStatus),
        tokenSubject: dieUnused,
      })
    ),
    AttachmentStoreMemory.pipe(Layer.provide(CryptoMemoryLive)),
    config
  );
  return { layer, recorded, control };
};
