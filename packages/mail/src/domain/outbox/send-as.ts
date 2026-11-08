import {
  type EmailAddress,
  parseAddressList,
  type Recipient,
} from "@avazal/schema/mail/sending/recipient";
import {
  defaultAlias,
  type SendAsAlias,
  type SendAsAliases,
} from "@avazal/schema/mail/sending/send-as";
import { Option } from "effect";
import { latestInbound } from "../replies/reply";
import type { RecipientMessage } from "../replies/reply-recipients";

export const chooseAlias = (
  aliases: SendAsAliases,
  requested: EmailAddress | null
): Option.Option<SendAsAlias> =>
  requested === null
    ? Option.some(defaultAlias(aliases))
    : Option.fromNullable(aliases.find((alias) => alias.email === requested));

export const replyAlias = (
  aliases: SendAsAliases,
  messages: readonly RecipientMessage[]
): SendAsAlias => {
  const target = latestInbound(messages);
  const addressed = parseAddressList(
    `${target?.toAddress ?? ""},${target?.ccAddress ?? ""}`
  );
  for (const { email } of addressed) {
    const alias = aliases.find((candidate) => candidate.email === email);
    if (alias !== undefined) {
      return alias;
    }
  }
  return defaultAlias(aliases);
};

export const aliasSender = (
  alias: SendAsAlias,
  ownerName: string | undefined
): Recipient => {
  const name = alias.displayName.trim() || ownerName?.trim() || "";
  return name === "" ? { email: alias.email } : { email: alias.email, name };
};
