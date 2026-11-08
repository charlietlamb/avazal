import {
  formatAddress,
  type ParsedAddress,
  parseAddress,
  parseAddressList,
  Recipient,
} from "@avazal/schema/mail/sending/recipient";
import { Array as Arr, Either, Option, Schema } from "effect";
import { latestInbound } from "./reply";

export interface RecipientMessage {
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly fromOwner: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly toAddress: string;
}

export interface ReplyRecipients {
  readonly cc: readonly Recipient[];
  readonly to: readonly Recipient[];
}

export interface ChosenRecipients {
  readonly cc: readonly Recipient[];
  readonly to: Arr.NonEmptyReadonlyArray<Recipient>;
}

export interface RecipientLines {
  readonly cc: readonly string[];
  readonly to: readonly string[];
}

const toRecipient = Schema.decodeUnknownOption(Recipient);

const NO_RECIPIENTS: ReplyRecipients = { to: [], cc: [] };

const distinct = (
  addresses: readonly ParsedAddress[],
  excluded: Set<string>
) => {
  const kept: Recipient[] = [];
  for (const address of addresses) {
    const recipient = toRecipient(address);
    if (Option.isSome(recipient) && !excluded.has(recipient.value.email)) {
      excluded.add(recipient.value.email);
      kept.push(recipient.value);
    }
  }
  return kept;
};

const senderSlot = (message: RecipientMessage) => {
  const replyTo = message.headers["reply-to"]?.trim() ?? "";
  return parseAddressList(replyTo === "" ? message.fromAddress : replyTo);
};

const isMailingList = (message: RecipientMessage) =>
  (message.headers["list-id"]?.trim() ?? "") !== "";

const ownerSet = (ownerAddresses: readonly string[]) =>
  new Set(ownerAddresses.map((address) => address.trim().toLowerCase()));

export const replyRecipients = (
  ownerAddresses: readonly string[],
  messages: readonly RecipientMessage[]
): ReplyRecipients => {
  const target = latestInbound(messages) ?? messages.at(-1);
  if (target === undefined) {
    return NO_RECIPIENTS;
  }
  const seen = ownerSet(ownerAddresses);
  if (!target.fromOwner && isMailingList(target)) {
    return { to: distinct(parseAddressList(target.fromAddress), seen), cc: [] };
  }
  const to = distinct(
    [
      ...(target.fromOwner ? [] : senderSlot(target)),
      ...parseAddressList(target.toAddress),
    ],
    seen
  );
  return { to, cc: distinct(parseAddressList(target.ccAddress), seen) };
};

export const recipientLines = (
  recipients: ReplyRecipients
): RecipientLines => ({
  to: recipients.to.map(formatAddress),
  cc: recipients.cc.map(formatAddress),
});

const unsendable = (lines: readonly string[]) =>
  lines.filter((line) => Option.isNone(toRecipient(parseAddress(line))));

export const chosenRecipients = (
  lines: RecipientLines
): Either.Either<ChosenRecipients, readonly string[]> => {
  const invalid = [...unsendable(lines.to), ...unsendable(lines.cc)];
  if (invalid.length > 0) {
    return Either.left(invalid);
  }
  const seen = new Set<string>();
  const to = distinct(lines.to.map(parseAddress), seen);
  const cc = distinct(lines.cc.map(parseAddress), seen);
  return Arr.isNonEmptyReadonlyArray(to)
    ? Either.right({ to, cc })
    : Either.left([]);
};
