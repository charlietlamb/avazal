import type { OutboxId, OutboxUpdate } from "@avazal/schema/outbox";
import {
  firstPhase,
  isSettledPhase,
  nextPhase,
  type SendEvent,
  type TrackedSend,
} from "@/mail/send-phase";

export type SendSnapshot = ReadonlyMap<OutboxId, TrackedSend>;

export type NewSend = Omit<TrackedSend, "phase">;

const makeSendTracker = (
  schedule: (run: () => void, delayMs: number) => void,
  clock: () => number
) => {
  let sends: SendSnapshot = new Map();
  const listeners = new Set<() => void>();

  const publish = (next: SendSnapshot) => {
    sends = next;
    for (const listener of listeners) {
      listener();
    }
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
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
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
    updated: (update: OutboxUpdate) =>
      advance(update.outboxId, { _tag: "Updated", update }),
    undone: (id: OutboxId) => advance(id, { _tag: "Undone" }),
    sentNow: (id: OutboxId) => advance(id, { _tag: "SentNow" }),
    watching: () =>
      [...sends.values()].some((send) => !isSettledPhase(send.phase)),
  };
};

export const sendTracker = makeSendTracker(
  (run, delayMs) => {
    setTimeout(run, delayMs);
  },
  () => Date.now()
);
