import { Context, Effect, Layer } from "effect";
import type { MailAccountId } from "../domain/account";
import type { Transient } from "../domain/errors";
import type { MailMessageId } from "../domain/events";

export interface ReadyMessagesShape {
  readonly notify: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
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
    notify: () => Effect.void,
    sweep: () => Effect.succeed(0),
  })
);
