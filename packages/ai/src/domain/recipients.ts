import type { DraftRecipients } from "@avazal/schema/mail-ai";
import { parseAddressList } from "./address";
import type { Address } from "./facts";
import { latestInbound } from "./should-draft";

export interface RecipientMessage {
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly fromOwner: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly toAddress: string;
}

const NEEDS_QUOTES = /[",;<>@()[\]\\:]/;

export const formatAddress = (address: Address) => {
  if (address.name === undefined) {
    return address.email;
  }
  const name = NEEDS_QUOTES.test(address.name)
    ? `"${address.name.replaceAll('"', "'")}"`
    : address.name;
  return `${name} <${address.email}>`;
};

const distinct = (addresses: readonly Address[], excluded: Set<string>) => {
  const kept: Address[] = [];
  for (const address of addresses) {
    if (address.email !== "" && !excluded.has(address.email)) {
      excluded.add(address.email);
      kept.push(address);
    }
  }
  return kept;
};

const senderSlot = (message: RecipientMessage) => {
  const replyTo = message.headers["reply-to"]?.trim() ?? "";
  return parseAddressList(replyTo === "" ? message.fromAddress : replyTo);
};

export const replyRecipients = (
  ownerEmail: string,
  messages: readonly RecipientMessage[]
): DraftRecipients => {
  const target = latestInbound(messages) ?? messages.at(-1);
  if (target === undefined) {
    return { to: [], cc: [] };
  }
  const seen = new Set([ownerEmail.toLowerCase()]);
  const to = distinct(
    [
      ...(target.fromOwner ? [] : senderSlot(target)),
      ...parseAddressList(target.toAddress),
    ],
    seen
  );
  const cc = distinct(parseAddressList(target.ccAddress), seen);
  return { to: to.map(formatAddress), cc: cc.map(formatAddress) };
};
