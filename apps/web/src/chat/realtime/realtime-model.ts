import type { Presence } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { TypingSignal } from "@/chat/data/chat-feed";
import type { AgentStatusEntry } from "@/chat/status/agent-status-model";

const TYPING_TTL_MS = 6000;
export const TYPING_SEND_EVERY_MS = 3000;
export const HEARTBEAT_EVERY_MS = 30_000;
export const MOST_WATCHED = 50;

const MINUTE_MS = 60_000;

interface TypingEntry extends TypingSignal {
  readonly expiresAt: number;
}

export interface RealtimeState {
  readonly agents: readonly AgentStatusEntry[];
  readonly presences: ReadonlyMap<string, Presence>;
  readonly typing: readonly TypingEntry[];
}

export const EMPTY_REALTIME: RealtimeState = {
  agents: [],
  presences: new Map(),
  typing: [],
};

export const presenceKey = (
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) => `${workspaceId}:${memberId}`;

export type TypingPlace = Omit<TypingSignal, "workspaceId">;

const sameTyping = (a: TypingPlace, b: TypingPlace) =>
  a.conversationId === b.conversationId &&
  a.threadRootId === b.threadRootId &&
  a.memberId === b.memberId;

export const withPresences = (
  state: RealtimeState,
  workspaceId: ChatWorkspaceId,
  presences: readonly Presence[]
): RealtimeState => {
  const next = new Map(state.presences);
  for (const presence of presences) {
    next.set(presenceKey(workspaceId, presence.memberId), presence);
  }
  return { ...state, presences: next };
};

export const withTyping = (
  state: RealtimeState,
  signal: TypingSignal,
  now: number
): RealtimeState => ({
  ...state,
  typing: [
    ...state.typing.filter(
      (entry) => entry.expiresAt > now && !sameTyping(entry, signal)
    ),
    { ...signal, expiresAt: now + TYPING_TTL_MS },
  ],
});

export const withSpoken = (
  state: RealtimeState,
  spoken: TypingPlace
): RealtimeState => {
  const typing = state.typing.filter((entry) => !sameTyping(entry, spoken));
  return typing.length === state.typing.length ? state : { ...state, typing };
};

export const typingIn = (
  state: RealtimeState,
  conversationId: ConversationId,
  threadRootId: ExternalId | null,
  now: number
): readonly ExternalId[] =>
  state.typing
    .filter(
      (entry) =>
        entry.conversationId === conversationId &&
        entry.threadRootId === threadRootId &&
        entry.expiresAt > now
    )
    .map((entry) => entry.memberId);

export const nextTypingExpiry = (
  state: RealtimeState,
  now: number
): number | null => {
  const live = state.typing
    .map((entry) => entry.expiresAt)
    .filter((at) => at > now);
  return live.length === 0 ? null : Math.min(...live);
};

export interface TypingLine {
  readonly verb: "is typing" | "are typing";
  readonly who: string;
}

const others = (count: number) =>
  `${count} ${count === 1 ? "other" : "others"}`;

export const typingLine = (names: readonly string[]): TypingLine | null => {
  const [first, second] = names;
  if (first === undefined) {
    return null;
  }
  if (second === undefined) {
    return { verb: "is typing", who: first };
  }
  return {
    verb: "are typing",
    who:
      names.length === 2
        ? `${first} and ${second}`
        : `${first}, ${second} and ${others(names.length - 2)}`,
  };
};

type PresenceDot = "live" | "approximate" | "away";

export interface PresenceLook {
  readonly dot: PresenceDot;
  readonly label: string;
}

const minutesAgo = (at: Date, now: Date) =>
  Math.max(1, Math.round((now.getTime() - at.getTime()) / MINUTE_MS));

const activeAgo = (at: Date, now: Date) => {
  const minutes = minutesAgo(at, now);
  return minutes === 1
    ? "Active a minute ago"
    : `Active ${minutes} minutes ago`;
};

export const presenceLook = (
  presence: Presence | null,
  now: Date
): PresenceLook | null => {
  if (presence === null || presence.state === "unknown") {
    return null;
  }
  if (presence.state === "away") {
    return { dot: "away", label: "Away" };
  }
  if (presence.source === "avazal") {
    return { dot: "live", label: "Active" };
  }
  return { dot: "approximate", label: activeAgo(presence.checkedAt, now) };
};

export const presenceNotes = (
  presence: Presence | null,
  now: Date
): readonly string[] =>
  presence === null
    ? []
    : [
        presence.dndUntil !== null && presence.dndUntil > now
          ? "Notifications paused"
          : null,
        presence.inCall ? "In a huddle" : null,
      ].filter((note): note is string => note !== null);
