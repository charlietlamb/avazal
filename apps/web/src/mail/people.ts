import type { ThreadMessage } from "@avazal/schema/mail-ai";
import {
  type Address,
  firstName,
  parseAddressList,
  senderName,
} from "@/mail/addresses";
import { dayRange } from "@/mail/mail-time";

export interface Owner {
  readonly email: string | null;
}

const isOwnerAddress = (owner: Owner, address: Address) =>
  owner.email !== null && address.email === owner.email.toLowerCase();

const label = (owner: Owner, address: Address) =>
  isOwnerAddress(owner, address) ? "you" : firstName(address.name);

export const messageSender = (message: ThreadMessage) =>
  senderName(message.from, message.fromEmail);

export const senderLabel = (message: ThreadMessage) =>
  message.fromOwner ? "You" : messageSender(message);

export const recipientsLine = (message: ThreadMessage, owner: Owner) => {
  const to = parseAddressList(message.to).map((address) =>
    label(owner, address)
  );
  const cc = parseAddressList(message.cc).map((address) =>
    label(owner, address)
  );
  const parts = [
    to.length > 0 ? `to ${to.join(", ")}` : null,
    cc.length > 0 ? `cc ${cc.join(", ")}` : null,
  ];
  return parts.filter((part) => part !== null).join(" · ");
};

export const counterpart = (
  messages: readonly ThreadMessage[],
  owner: Owner
): Address | null => {
  const latest = messages.at(-1);
  if (!latest) {
    return null;
  }
  return (
    parseAddressList(latest.to).find(
      (address) => !isOwnerAddress(owner, address)
    ) ?? null
  );
};

export const participants = (messages: readonly ThreadMessage[]) => {
  const seen = new Map<string, ThreadMessage>();
  for (const message of messages) {
    const email = message.fromEmail.toLowerCase();
    if (!(message.fromOwner || seen.has(email))) {
      seen.set(email, message);
    }
  }
  return [...seen.values()];
};

const nameInThread = (message: ThreadMessage) =>
  message.fromOwner ? "you" : firstName(messageSender(message));

export const foldSummary = (messages: readonly ThreadMessage[]) => {
  const names = [...new Set(messages.map(nameInThread))];
  const first = messages[0];
  const last = messages.at(-1);
  const range = first && last ? dayRange(first.sentAt, last.sentAt) : "";
  return {
    count: `${messages.length} more message${messages.length === 1 ? "" : "s"}`,
    detail: [names.join(", "), range].filter(Boolean).join(" · "),
  };
};

const joinNames = (names: readonly string[]) => {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

export const participantsSummary = (messages: readonly ThreadMessage[]) => {
  const names = participants(messages).map((message) =>
    firstName(messageSender(message))
  );
  const withOwner = messages.some((message) => message.fromOwner)
    ? [...names, "you"]
    : names;
  const count = `${messages.length} message${messages.length === 1 ? "" : "s"}`;
  return [joinNames(withOwner), count].filter(Boolean).join(" · ");
};
