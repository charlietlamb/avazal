import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import type {
  OutboxId,
  OutboxSource,
  SendFailure,
} from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, type Option } from "effect";
import type { OutgoingEmail } from "../../domain/mime/outgoing";
import type { OutboxEntry } from "../../domain/outbox/outbox";
import type { SentMessage } from "../../ports/mail-provider";
import { makeOutboxQueries } from "./outbox-queries";
import { makeOutboxTransitions } from "./outbox-transitions";

export interface NewOutboxEntry {
  readonly accountId: MailAccountId;
  readonly acknowledged: readonly Acknowledgement[];
  readonly id: OutboxId;
  readonly message: OutgoingEmail;
  readonly now: Date;
  readonly organizationId: string;
  readonly sendAt: Date;
  readonly source: OutboxSource;
  readonly sourceId: string;
  readonly userId: string;
}

export interface Lease {
  readonly accountId: MailAccountId;
  readonly claimedAt: Date;
  readonly id: OutboxId;
}

export interface OutboxRepositoryShape {
  readonly byMessageId: (
    messageId: string
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly cancel: (
    owner: Session,
    id: OutboxId,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly claim: (
    id: OutboxId,
    now: Date,
    leaseExpiredBefore: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly due: (
    now: Date,
    leaseExpiredBefore: Date,
    limit: number
  ) => Effect.Effect<readonly OutboxId[]>;
  readonly fail: (
    lease: Lease,
    failure: SendFailure,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly findSent: (
    owner: Session,
    providerMessageId: string
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly finish: (
    lease: Lease,
    sent: SentMessage,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly firstCreatedAt: (
    accountId: MailAccountId
  ) => Effect.Effect<Option.Option<Date>>;
  readonly get: (id: OutboxId) => Effect.Effect<Option.Option<OutboxEntry>>;

  readonly insert: (entry: NewOutboxEntry) => Effect.Effect<OutboxEntry>;
  readonly listScheduled: (
    owner: Session
  ) => Effect.Effect<readonly OutboxEntry[]>;
  readonly liveSince: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly OutboxEntry[]>;
  readonly markSettled: (id: OutboxId, now: Date) => Effect.Effect<void>;
  readonly release: (
    lease: Lease,
    sendAt: Date,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly reschedule: (
    owner: Session,
    id: OutboxId,
    sendAt: Date,
    now: Date
  ) => Effect.Effect<Option.Option<OutboxEntry>>;
  readonly unsettled: (
    updatedBefore: Date,
    limit: number
  ) => Effect.Effect<readonly OutboxEntry[]>;
}

export class OutboxRepository extends Context.Tag(
  "@avazal/mail/OutboxRepository"
)<OutboxRepository, OutboxRepositoryShape>() {}

export const OutboxRepositoryLive: Layer.Layer<
  OutboxRepository,
  never,
  Database | SealedTables
> = Layer.effect(
  OutboxRepository,
  Effect.gen(function* () {
    return OutboxRepository.of({
      ...(yield* makeOutboxTransitions),
      ...(yield* makeOutboxQueries),
    });
  })
);
