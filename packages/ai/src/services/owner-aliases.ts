import type { MailAccountId } from "@avazal/mail/account";
import type { SendAsShape } from "@avazal/mail/send-as";
import type { SendAsAliases } from "@avazal/schema/send-as";
import { Effect, Option } from "effect";

export const aliasEmails = (aliases: Option.Option<SendAsAliases>) =>
  Option.match(aliases, {
    onNone: (): readonly string[] => [],
    onSome: (found) => found.map((alias) => alias.email.toLowerCase()),
  });

export const ownerAliases = (sendAs: SendAsShape, accountId: MailAccountId) =>
  Effect.map(Effect.option(sendAs.aliases(accountId)), aliasEmails);
