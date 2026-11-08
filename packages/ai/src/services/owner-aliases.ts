import type { SendAsShape } from "@avazal/mail/services/outbox/send-as";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { SendAsAliases } from "@avazal/schema/mail/sending/send-as";
import { Effect, Option } from "effect";

export const aliasEmails = (aliases: Option.Option<SendAsAliases>) =>
  Option.match(aliases, {
    onNone: (): readonly string[] => [],
    onSome: (found) => found.map((alias) => alias.email.toLowerCase()),
  });

export const optionalAliases = (
  sendAs: SendAsShape,
  accountId: MailAccountId
) =>
  sendAs.aliases(accountId).pipe(
    Effect.tapError((error) =>
      Effect.logWarning("send-as aliases unavailable").pipe(
        Effect.annotateLogs({ accountId, reason: error._tag })
      )
    ),
    Effect.option
  );

export const ownerAliases = (sendAs: SendAsShape, accountId: MailAccountId) =>
  Effect.map(optionalAliases(sendAs, accountId), aliasEmails);
