import type { Presence } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type { TypingSignal } from "@/chat/chat-feed";
import {
  EMPTY_REALTIME,
  MOST_WATCHED,
  nextTypingExpiry,
  type RealtimeState,
  withPresences,
  withTyping,
} from "@/chat/realtime-model";

interface RealtimeSnapshot {
  readonly at: number;
  readonly state: RealtimeState;
}

let snapshot: RealtimeSnapshot = { at: 0, state: EMPTY_REALTIME };
let expiry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const watched = new Map<ExternalId, number>();
const watchListeners = new Set<() => void>();

const notify = (targets: ReadonlySet<() => void>) => {
  for (const listener of targets) {
    listener();
  }
};

const listen = (targets: Set<() => void>) => (listener: () => void) => {
  targets.add(listener);
  return () => {
    targets.delete(listener);
  };
};

const commit = (state: RealtimeState) => {
  const at = Date.now();
  snapshot = { at, state };
  if (expiry !== undefined) {
    clearTimeout(expiry);
    expiry = undefined;
  }
  const next = nextTypingExpiry(state, at);
  if (next !== null) {
    expiry = setTimeout(() => commit(snapshot.state), next - at);
  }
  notify(listeners);
};

const watch = (memberIds: readonly ExternalId[]) => {
  const added = memberIds.filter((memberId) => !watched.has(memberId));
  for (const memberId of memberIds) {
    watched.set(memberId, (watched.get(memberId) ?? 0) + 1);
  }
  if (added.length > 0) {
    notify(watchListeners);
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
  subscribe: listen(listeners),
  presences: (workspaceId: ChatWorkspaceId, presences: readonly Presence[]) =>
    commit(withPresences(snapshot.state, workspaceId, presences)),
  typing: (signal: TypingSignal) =>
    commit(withTyping(snapshot.state, signal, Date.now())),
  watch,
  watched: (): readonly ExternalId[] =>
    [...watched.keys()].slice(0, MOST_WATCHED),
  onWatchChange: listen(watchListeners),
};
