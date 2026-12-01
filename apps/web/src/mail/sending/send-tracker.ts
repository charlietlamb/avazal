import type {
  OutboxId,
  OutboxUpdate,
} from "@avazal/schema/mail/sending/outbox";
import { createListeners } from "@/lib/storage/external-store";
import {
  firstPhase,
  nextPhase,
  type SendEvent,
  type TrackedSend,
} from "@/mail/sending/send-phase";

export type SendSnapshot = ReadonlyMap<OutboxId, TrackedSend>;

export type NewSend = Omit<TrackedSend, "phase">;

const makeSendTracker = (
  schedule: (run: () => void, delayMs: number) => void,
  clock: () => number
) => {
  let sends: SendSnapshot = new Map();
  const { notify, subscribe } = createListeners();

  const publish = (next: SendSnapshot) => {
    sends = next;
    notify();
  };

  const advance = (id: OutboxId, event: SendEvent) => {
    const send = sends.get(id);
    if (send === undefined) {
      return;
    }
    const phase = nextPhase(send.phase, event);
    if (phase !== send.phase) {
      publish(new Map(sends).set(id, { ...send, phase }));
    }
  };

  return {
    snapshot: () => sends,
    subscribe,
    track: (send: NewSend) => {
      const phase = firstPhase(send);
      publish(new Map(sends).set(send.outboxId, { ...send, phase }));
      if (phase._tag !== "Undoable") {
        return;
      }
      schedule(
        () => advance(send.outboxId, { _tag: "WindowClosed" }),
        Math.max(0, send.undoUntil.getTime() - clock())
      );
    },
    forget: (id: OutboxId) => {
      if (sends.has(id)) {
        const next = new Map(sends);
        next.delete(id);
        publish(next);
      }
    },
    updated: (update: OutboxUpdate) =>
      advance(update.outboxId, { _tag: "Updated", update }),
    undone: (id: OutboxId) => advance(id, { _tag: "Undone" }),
    sentNow: (id: OutboxId) => advance(id, { _tag: "SentNow" }),
  };
};

export const sendTracker = makeSendTracker(
  (run, delayMs) => {
    setTimeout(run, delayMs);
  },
  () => Date.now()
);
