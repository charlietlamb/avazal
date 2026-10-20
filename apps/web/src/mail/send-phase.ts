import type { ComposeDraftId, ThreadMessage } from "@avazal/schema/mail-ai";
import type { OutboxId, OutboxUpdate } from "@avazal/schema/outbox";
import { firstName, parseAddress } from "@/mail/addresses";

type SendOrigin =
  | { readonly kind: "compose"; readonly composeId: ComposeDraftId }
  | {
      readonly kind: "reply";
      readonly threadId: string;
      readonly message: ThreadMessage;
    };

export type SendPhase =
  | { readonly _tag: "Undoable" }
  | { readonly _tag: "Scheduled" }
  | { readonly _tag: "Sending" }
  | { readonly _tag: "Retrying"; readonly retryAt: Date }
  | { readonly _tag: "Sent" }
  | { readonly _tag: "Undone" }
  | { readonly _tag: "Failed"; readonly reconnect: boolean };

export interface TrackedSend {
  readonly acceptedAt: Date;
  readonly origin: SendOrigin;
  readonly outboxId: OutboxId;
  readonly phase: SendPhase;
  readonly recipient: string;
  readonly sendAt: Date;
  readonly undoUntil: Date;
}

export type SendEvent =
  | { readonly _tag: "WindowClosed" }
  | { readonly _tag: "Undone" }
  | { readonly _tag: "SentNow" }
  | { readonly _tag: "Updated"; readonly update: OutboxUpdate };

const SENDING: SendPhase = { _tag: "Sending" };

export const firstPhase = (send: {
  readonly sendAt: Date;
  readonly undoUntil: Date;
}): SendPhase =>
  send.sendAt.getTime() > send.undoUntil.getTime()
    ? { _tag: "Scheduled" }
    : { _tag: "Undoable" };

const TERMINAL = new Set<SendPhase["_tag"]>(["Sent", "Undone", "Failed"]);

export const isSettledPhase = (phase: SendPhase) => TERMINAL.has(phase._tag);

const fromUpdate = (phase: SendPhase, update: OutboxUpdate): SendPhase => {
  switch (update.status) {
    case "sent":
      return { _tag: "Sent" };
    case "cancelled":
      return { _tag: "Undone" };
    case "failed":
      return {
        _tag: "Failed",
        reconnect: update.error?._tag === "ReconnectRequired",
      };
    case "sending":
      return SENDING;
    default:
      return update.attempts > 0
        ? { _tag: "Retrying", retryAt: update.sendAt }
        : phase;
  }
};

export const nextPhase = (phase: SendPhase, event: SendEvent): SendPhase => {
  if (isSettledPhase(phase)) {
    return phase;
  }
  switch (event._tag) {
    case "WindowClosed":
      return phase._tag === "Undoable" ? SENDING : phase;
    case "Undone":
      return { _tag: "Undone" };
    case "SentNow":
      return phase._tag === "Scheduled" ? SENDING : phase;
    default:
      return fromUpdate(phase, event.update);
  }
};

export const recipientLabel = (to: readonly string[]) => {
  const [first, ...rest] = to;
  if (first === undefined) {
    return "your recipient";
  }
  const name = parseAddress(first).name;
  return rest.length === 0
    ? name
    : `${firstName(name)} and ${rest.length} more`;
};

const canUndo = (send: TrackedSend, now: number) =>
  send.phase._tag === "Undoable" && now < send.undoUntil.getTime();

export const latestUndoable = (
  sends: Iterable<TrackedSend>,
  now: number
): TrackedSend | undefined =>
  [...sends]
    .filter((send) => canUndo(send, now))
    .sort((a, b) => b.undoUntil.getTime() - a.undoUntil.getTime())[0];
