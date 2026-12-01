import type { ThreadMessage } from "@avazal/schema/mail/ai";
import {
  emailDomain,
  isFreeEmailDomain,
} from "@avazal/schema/mail/sending/email-domain";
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

const recipients = (message: ThreadMessage) => [
  ...parseAddressList(message.to),
  ...parseAddressList(message.cc),
];

const participantKey = (message: ThreadMessage) =>
  [message.fromEmail, ...recipients(message).map(({ email }) => email)]
    .map((email) => email.toLowerCase())
    .toSorted()
    .join(",");

export const recipientsChanged = (
  previous: ThreadMessage | undefined,
  message: ThreadMessage
) =>
  previous !== undefined &&
  participantKey(previous) !== participantKey(message);

export const recipientLine = (message: ThreadMessage, owner: Owner) => {
  const names = recipients(message).map((address) =>
    isOwnerAddress(owner, address) ? "you" : address.name
  );
  return `to ${shortNames(names).join(", ")}`;
};

const CROWDED_FROM = 4;
const SUMMARY_NAMES = 2;

export const crowdedRecipients = (message: ThreadMessage, owner: Owner) => {
  const all = recipients(message);
  if (all.length < CROWDED_FROM) {
    return null;
  }
  const names = all
    .map((address) => (isOwnerAddress(owner, address) ? "you" : address.name))
    .toSorted((a, b) => Number(b === "you") - Number(a === "you"));
  return {
    names: names.slice(0, SUMMARY_NAMES),
    others: names.length - SUMMARY_NAMES,
  };
};

export const senderOrg = (message: ThreadMessage) => {
  const domain = emailDomain(message.fromEmail);
  if (message.fromOwner || domain === null || isFreeEmailDomain(domain)) {
    return null;
  }
  const name = domain.split(".").at(-2);
  return name ? `${name.slice(0, 1).toUpperCase()}${name.slice(1)}` : null;
};
