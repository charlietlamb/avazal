import type { OutboxId, OutboxSource } from "@avazal/schema/outbox";
import { Context, type Effect } from "effect";
import type { MailAccountId } from "../domain/account";
import type { SettledStatus } from "../domain/outbox";

export interface Settlement {
  readonly accountId: MailAccountId;
  readonly organizationId: string;
  readonly outboxId: OutboxId;
  readonly source: OutboxSource;
  readonly sourceId: string;
  readonly status: SettledStatus;
}

export interface OutboxSourcesShape {
  readonly settled: (settlement: Settlement) => Effect.Effect<void>;
}

export class OutboxSources extends Context.Tag("@avazal/mail/OutboxSources")<
  OutboxSources,
  OutboxSourcesShape
>() {}
