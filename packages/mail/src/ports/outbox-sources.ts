import type { MailAccountId } from "@avazal/schema/mail/events";
import type {
  HeldReason,
  OutboxId,
  OutboxSource,
} from "@avazal/schema/mail/sending/outbox";
import { Context, type Effect, type Option } from "effect";
import type { OutboxEntry, SettledStatus } from "../domain/outbox/outbox";

export interface Settlement {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
  readonly outboxId: OutboxId;
  readonly source: OutboxSource;
  readonly sourceId: string;
  readonly status: SettledStatus;
}

export interface OutboxSourcesShape {
  readonly heldReason: (
    entry: OutboxEntry
  ) => Effect.Effect<Option.Option<HeldReason>>;
  readonly settled: (settlement: Settlement) => Effect.Effect<void>;
}

export class OutboxSources extends Context.Tag("@avazal/mail/OutboxSources")<
  OutboxSources,
  OutboxSourcesShape
>() {}
