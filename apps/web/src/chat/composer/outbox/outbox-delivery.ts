import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type {
  Outbox,
  OutboxEntry,
  OutboxStatus,
} from "@/chat/composer/outbox/outbox";
import type { SendFailureStatus } from "@/chat/composer/sending/send-failure";

const SENDING = { _tag: "Sending" } as const;
const DELIVERED = { _tag: "Delivered" } as const;
const OFFLINE_SEND_WINDOW_MS = 5 * 60_000;
const HELD_WHILE_OFFLINE: OutboxStatus = {
  _tag: "Failed",
  reason: "You were offline for over 5 minutes",
};
const IN_FLIGHT: ReadonlySet<OutboxStatus["_tag"]> = new Set([
  "Sending",
  "Delivered",
  "Unconfirmed",
  "Unsynced",
]);

export interface DeliveryPorts {
  readonly classify: (error: unknown) => SendFailureStatus;
  readonly isOnline: () => boolean;
  readonly landed: (entry: OutboxEntry, message: ChatMessage) => void;
  readonly needsReconnect: () => void;
  readonly now: () => Date;
  readonly outbox: Outbox;
  readonly send: (
    entry: OutboxEntry,
    delivered: () => void
  ) => Promise<ChatMessage>;
}

export interface OutboxDelivery {
  readonly deliver: (entry: OutboxEntry) => void;
  readonly queue: (entry: OutboxEntry) => void;
  readonly resendQueued: () => void;
}

export const createOutboxDelivery = ({
  classify,
  isOnline,
  landed,
  needsReconnect,
  now,
  outbox,
  send,
}: DeliveryPorts): OutboxDelivery => {
  const transmit = (entry: OutboxEntry) => {
    if (!isOnline()) {
      outbox.setStatus(entry.id, { _tag: "Waiting", since: now() });
      return;
    }
    outbox.setStatus(entry.id, SENDING);
    send(entry, () => outbox.setStatus(entry.id, DELIVERED)).then(
      (message) => landed(entry, message),
      (error: unknown) => {
        const status = classify(error);
        outbox.setStatus(entry.id, status);
        if (status._tag === "Reconnect") {
          needsReconnect();
        }
      }
    );
  };
  const deliver = (entry: OutboxEntry) => {
    const current = outbox.entries().find((pending) => pending.id === entry.id);
    if (current === undefined || IN_FLIGHT.has(current.status._tag)) {
      return;
    }
    transmit(current);
  };
  const waitedTooLong = (status: OutboxStatus) =>
    status._tag === "Waiting" &&
    now().getTime() - status.since.getTime() > OFFLINE_SEND_WINDOW_MS;
  return {
    deliver,
    queue: (entry) => {
      outbox.add(entry);
      transmit(entry);
    },
    resendQueued: () => {
      for (const entry of outbox.entries()) {
        if (waitedTooLong(entry.status)) {
          outbox.setStatus(entry.id, HELD_WHILE_OFFLINE);
        } else if (entry.status._tag === "Waiting") {
          deliver(entry);
        }
      }
    },
  };
};

export const resendOnReconnect = (
  target: EventTarget,
  resend: () => void
): (() => void) => {
  const listening = new AbortController();
  target.addEventListener("online", resend, { signal: listening.signal });
  return () => listening.abort();
};
