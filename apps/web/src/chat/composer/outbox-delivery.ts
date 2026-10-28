import type { ChatMessage } from "@avazal/schema/chat-message";
import type { Outbox, OutboxEntry } from "@/chat/composer/outbox";
import type { SendFailureStatus } from "@/chat/composer/send-failure";

const SENDING = { _tag: "Sending" } as const;
const WAITING = { _tag: "Waiting" } as const;

export interface DeliveryPorts {
  readonly classify: (error: unknown) => SendFailureStatus;
  readonly isOnline: () => boolean;
  readonly landed: (entry: OutboxEntry, message: ChatMessage) => void;
  readonly needsReconnect: () => void;
  readonly outbox: Outbox;
  readonly send: (entry: OutboxEntry) => Promise<ChatMessage>;
}

export interface OutboxDelivery {
  readonly deliver: (entry: OutboxEntry) => void;
  readonly resendQueued: () => void;
}

export const createOutboxDelivery = ({
  classify,
  isOnline,
  landed,
  needsReconnect,
  outbox,
  send,
}: DeliveryPorts): OutboxDelivery => {
  const deliver = (entry: OutboxEntry) => {
    const current = outbox.entries().find((pending) => pending.id === entry.id);
    if (
      current?.status._tag === "Unconfirmed" ||
      current?.status._tag === "Unsynced"
    ) {
      return;
    }
    if (!isOnline()) {
      outbox.setStatus(entry.id, WAITING);
      return;
    }
    outbox.setStatus(entry.id, SENDING);
    send(entry).then(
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
  return {
    deliver,
    resendQueued: () => {
      for (const entry of outbox.entries()) {
        if (entry.status._tag === "Waiting") {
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
