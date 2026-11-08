import type { Presence } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { AgentStatusSignal, TypingSignal } from "@/chat/data/chat-feed";
import {
  EMPTY_REALTIME,
  MOST_WATCHED,
  nextTypingExpiry,
  type RealtimeState,
  type TypingPlace,
  withPresences,
  withSpoken,
  withTyping,
} from "@/chat/realtime/realtime-model";
import {
  nextAgentExpiry,
  withAgentStatus,
} from "@/chat/status/agent-status-model";
import { createListeners } from "@/lib/storage/external-store";

interface RealtimeSnapshot {
  readonly at: number;
  readonly state: RealtimeState;
}

let snapshot: RealtimeSnapshot = { at: 0, state: EMPTY_REALTIME };
let expiry: ReturnType<typeof setTimeout> | undefined;
const changes = createListeners();
const watched = new Map<ExternalId, number>();
const watchChanges = createListeners();

const commit = (state: RealtimeState) => {
  const at = Date.now();
  snapshot = { at, state };
  if (expiry !== undefined) {
    clearTimeout(expiry);
    expiry = undefined;
  }
  const next = [
    nextTypingExpiry(state, at),
    nextAgentExpiry(state.agents, at),
  ].filter((value) => value !== null);
  if (next.length > 0) {
    expiry = setTimeout(() => commit(snapshot.state), Math.min(...next) - at);
  }
  changes.notify();
};

const watch = (memberIds: readonly ExternalId[]) => {
  const added = memberIds.filter((memberId) => !watched.has(memberId));
  for (const memberId of memberIds) {
    watched.set(memberId, (watched.get(memberId) ?? 0) + 1);
  }
  if (added.length > 0) {
    watchChanges.notify();
  }
  return () => {
    for (const memberId of memberIds) {
      const count = (watched.get(memberId) ?? 1) - 1;
      if (count <= 0) {
        watched.delete(memberId);
      } else {
        watched.set(memberId, count);
      }
    }
  };
};

export const realtimeStore = {
  snapshot: () => snapshot,
  subscribe: changes.subscribe,
  presences: (workspaceId: ChatWorkspaceId, presences: readonly Presence[]) =>
    commit(withPresences(snapshot.state, workspaceId, presences)),
  typing: (signal: TypingSignal) =>
    commit(withTyping(snapshot.state, signal, Date.now())),
  agentStatus: (signal: AgentStatusSignal) =>
    commit({
      ...snapshot.state,
      agents: withAgentStatus(snapshot.state.agents, signal, Date.now()),
    }),
  agentsLost: () => {
    if (snapshot.state.agents.length > 0) {
      commit({ ...snapshot.state, agents: [] });
    }
  },
  spoke: (place: TypingPlace) => {
    const next = withSpoken(snapshot.state, place);
    if (next !== snapshot.state) {
      commit(next);
    }
  },
  watch,
  watched: (): readonly ExternalId[] =>
    [...watched.keys()].slice(0, MOST_WATCHED),
  onWatchChange: watchChanges.subscribe,
};
