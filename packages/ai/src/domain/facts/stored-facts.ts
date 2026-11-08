import {
  parseAddress,
  parseAddressList,
} from "@avazal/schema/mail/sending/recipient";
import { EARLIER_MESSAGES } from "../state";
import type { MessageFacts } from "./facts";

interface FactsMessage {
  readonly ccAddress: string;
  readonly deliveryReport?: boolean;
  readonly fromAddress: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly id: string;
  readonly providerLabels: readonly string[];
  readonly snippet: string;
  readonly subject: string;
  readonly toAddress: string;
}

export interface FactsSource {
  readonly contactThreads: number;
  readonly message: FactsMessage;
  readonly owner: { readonly email: string; readonly name: string };
  readonly ownerAliases: readonly string[];
  readonly texts: ReadonlyMap<string, string>;
  readonly thread: readonly FactsMessage[];
}

export const isFromOwner = (message: {
  readonly providerLabels: readonly string[];
}) => message.providerLabels.includes("SENT");

const SPAM_OR_TRASH = ["SPAM", "TRASH"];

export const inSpamOrTrash = (message: {
  readonly providerLabels: readonly string[];
}) => message.providerLabels.some((label) => SPAM_OR_TRASH.includes(label));

const textOf = (source: FactsSource, message: FactsMessage) =>
  source.texts.get(message.id) ?? message.snippet;

const bodyOf = (source: FactsSource, message: FactsMessage) =>
  source.texts.get(message.id) ?? `${message.subject}\n\n${message.snippet}`;

export const toMessageFacts = (source: FactsSource): MessageFacts => {
  const { message, thread } = source;
  const position = thread.findIndex((candidate) => candidate.id === message.id);
  const earlier = thread.slice(0, Math.max(position, 0));
  const latest = thread.at(-1);
  return {
    messageId: message.id,
    owner: { email: source.owner.email.toLowerCase(), name: source.owner.name },
    ownerAliases: source.ownerAliases,
    from: parseAddress(message.fromAddress),
    to: parseAddressList(message.toAddress),
    cc: parseAddressList(message.ccAddress),
    subject: message.subject,
    snippet: message.snippet,
    body: bodyOf(source, message),
    headers: message.headers,
    gmailLabels: message.providerLabels,
    deliveryReport: message.deliveryReport ?? false,
    relationship: {
      isKnownContact: source.contactThreads > 0,
      senderReplyCount: source.contactThreads,
      userStartedThread: thread[0] !== undefined && isFromOwner(thread[0]),
    },
    thread: {
      ownerSentLast:
        latest !== undefined && latest.id !== message.id && isFromOwner(latest),
      earlier: earlier.slice(-EARLIER_MESSAGES).map((candidate) => ({
        fromOwner: isFromOwner(candidate),
        from: parseAddress(candidate.fromAddress).email,
        body: textOf(source, candidate),
      })),
    },
  };
};
