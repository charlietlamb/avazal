import type { Interaction } from "@avazal/schema/contacts";
import { normalizeAddress } from "./eligibility";

export interface ThreadMessage {
  readonly at: Date;
  readonly from: string;
  readonly id: string;
  readonly recipients: readonly string[];
  readonly threadId: string;
}

const MINUTE_MS = 60_000;

/* Messages arrive oldest first. A Replied pairs a counterpart's first
   message after the user last wrote to them. */
export const threadInteractions = (
  thread: readonly ThreadMessage[],
  ownerAddresses: readonly string[]
): readonly Interaction[] => {
  const owners = new Set(ownerAddresses.map(normalizeAddress));
  const awaiting = new Map<string, Date>();
  return thread.flatMap((message): Interaction[] => {
    const from = normalizeAddress(message.from);
    const base = {
      at: message.at,
      sourceId: message.id,
      threadId: message.threadId,
    };
    if (owners.has(from)) {
      const recipients = [
        ...new Set(message.recipients.map(normalizeAddress)),
      ].filter((address) => address !== "" && !owners.has(address));
      for (const address of recipients) {
        awaiting.set(address, message.at);
      }
      return recipients.map((address) => ({
        _tag: "EmailSent",
        address,
        ...base,
      }));
    }
    const received: Interaction = {
      _tag: "EmailReceived",
      address: from,
      ...base,
    };
    const askedAt = awaiting.get(from);
    if (askedAt === undefined) {
      return [received];
    }
    awaiting.delete(from);
    const latencyMinutes = Math.max(
      0,
      Math.round((message.at.getTime() - askedAt.getTime()) / MINUTE_MS)
    );
    return [
      received,
      { _tag: "Replied", address: from, latencyMinutes, ...base },
    ];
  });
};
