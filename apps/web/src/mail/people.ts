import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { dayRange } from "@avazal/ui/lib/time/time-label";
import {
  type Address,
  firstName,
  parseAddressList,
  senderName,
} from "@/mail/compose/recipients/addresses";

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

export const messageSender = (message: ThreadMessage) =>
  senderName(message.from, message.fromEmail);

export const senderLabel = (message: ThreadMessage) =>
  message.fromOwner ? "You" : messageSender(message);

export const recipientGroups = (message: ThreadMessage, owner: Owner) =>
  [
    { label: "To", addresses: parseAddressList(message.to) },
    { label: "Cc", addresses: parseAddressList(message.cc) },
  ]
    .filter((group) => group.addresses.length > 0)
    .map((group) => ({
      label: group.label,
      addresses: group.addresses.map((address) => ({
        ...address,
        you: isOwnerAddress(owner, address),
      })),
    }));

const senders = (messages: readonly ThreadMessage[]) => {
  const seen = new Map<string, ThreadMessage>();
  for (const message of messages) {
    const email = message.fromEmail.toLowerCase();
    if (!seen.has(email)) {
      seen.set(email, message);
    }
  }
  return [...seen.values()];
};

export const foldSummary = (
  folded: readonly ThreadMessage[],
  thread: readonly ThreadMessage[]
) => {
  const first = folded[0];
  const last = folded.at(-1);
  return {
    count: `${folded.length} more`,
    people: senders(thread),
    range: first && last ? dayRange(first.sentAt, last.sentAt) : "",
  };
};
