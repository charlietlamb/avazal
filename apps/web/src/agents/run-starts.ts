import type { RunSelection as AgentPick } from "@avazal/schema/agents/run-selection";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { createStore, useStore } from "@/lib/storage/external-store";

export type RunStart =
  | {
      readonly _tag: "Starting";
      readonly pick: AgentPick;
      readonly since: Date;
    }
  | {
      readonly _tag: "Failed";
      readonly reason: string;
      readonly retry: () => void;
    };

export type StartFailure = Extract<RunStart, { _tag: "Failed" }>;

type MessageId = ChatMessage["id"];

const starts = createStore<ReadonlyMap<MessageId, RunStart>>(new Map());

export const recordStart = (message: MessageId, start: RunStart | null) => {
  const current = starts.get();
  if (start === null && !current.has(message)) {
    return;
  }
  const next = new Map(current);
  if (start === null) {
    next.delete(message);
  } else {
    next.set(message, start);
  }
  starts.set(next);
};

export const useRunStart = (message: MessageId) =>
  useStore(starts, (current) => current.get(message));
