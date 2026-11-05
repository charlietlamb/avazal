import type { Transient } from "@avazal/schema/provider-errors";
import { Context, Effect, Layer } from "effect";
import type { MailAccountId } from "../domain/account";
import type { MailMessageId } from "../domain/events";
import type { Priority } from "./mail-provider";

export interface ReadyMessagesShape {
  readonly backfillCompleted: (
    accountId: MailAccountId
  ) => Effect.Effect<void, Transient>;
  readonly notify: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[],
    priority: Priority
  ) => Effect.Effect<void, Transient>;
  readonly sweep: () => Effect.Effect<number, Transient>;
}

export class ReadyMessages extends Context.Tag("@avazal/mail/ReadyMessages")<
  ReadyMessages,
  ReadyMessagesShape
>() {}

export const ReadyMessagesNoop = Layer.succeed(
  ReadyMessages,
  ReadyMessages.of({
    backfillCompleted: () => Effect.void,
    notify: () => Effect.void,
    sweep: () => Effect.succeed(0),
  })
);
