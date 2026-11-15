import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { createStore, useStore } from "@/lib/storage/external-store";

export interface StartFailure {
  readonly reason: string;
  readonly retry: () => void;
}

type MessageId = ChatMessage["id"];

const failures = createStore<ReadonlyMap<MessageId, StartFailure>>(new Map());

export const recordStartFailure = (
  message: MessageId,
  failure: StartFailure | null
) => {
  const current = failures.get();
  if (failure === null && !current.has(message)) {
    return;
  }
  const next = new Map(current);
  if (failure === null) {
    next.delete(message);
  } else {
    next.set(message, failure);
  }
  failures.set(next);
};

export const useStartFailure = (message: MessageId) =>
  useStore(failures, (current) => current.get(message));
