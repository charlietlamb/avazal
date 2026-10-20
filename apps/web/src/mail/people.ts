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

export const shortNames = (names: readonly string[]) => {
  const counts = new Map<string, number>();
  for (const name of new Set(names)) {
    const first = firstName(name);
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  return names.map((name) => {
    const first = firstName(name);
    return (counts.get(first) ?? 0) > 1 ? name : first;
  });
};

const labels = (owner: Owner, addresses: readonly Address[]) => {
  const short = shortNames(addresses.map((address) => address.name));
  return addresses.map((address, index) =>
    isOwnerAddress(owner, address) ? "you" : (short[index] ?? address.name)
  );
};

export const messageSender = (message: ThreadMessage) =>
  senderName(message.from, message.fromEmail);

export const senderLabel = (message: ThreadMessage) =>
  message.fromOwner ? "You" : messageSender(message);

export const recipientsLine = (message: ThreadMessage, owner: Owner) => {
  const toAddresses = parseAddressList(message.to);
  const all = labels(owner, [...toAddresses, ...parseAddressList(message.cc)]);
  const to = all.slice(0, toAddresses.length);
  const cc = all.slice(toAddresses.length);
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

const namesInThread = (messages: readonly ThreadMessage[]) => {
  const short = shortNames(messages.map(messageSender));
  return messages.map((message, index) =>
    message.fromOwner ? "you" : (short[index] ?? messageSender(message))
  );
};

export const foldSummary = (messages: readonly ThreadMessage[]) => {
  const names = [...new Set(namesInThread(messages))];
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
  const names = shortNames(participants(messages).map(messageSender));
  const withOwner = messages.some((message) => message.fromOwner)
    ? [...names, "you"]
    : names;
  const count = `${messages.length} message${messages.length === 1 ? "" : "s"}`;
  return [joinNames(withOwner), count].filter(Boolean).join(" · ");
};
