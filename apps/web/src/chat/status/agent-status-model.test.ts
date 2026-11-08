import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatAgentStatusFrame } from "@avazal/schema/chat/live-events";
import {
  type AgentStatusEntry,
  agentStatusLines,
  agentsIn,
  nextAgentExpiry,
  withAgentStatus,
} from "@/chat/status/agent-status-model";

const NOW = 1_000_000;
const TWO_MINUTES = 120_000;
const ONE_HOUR = 3_600_000;
const conversationId = ConversationId.make("chcv_design");
const root = ExternalId.make("1700000000.000100");

const frame = (
  overrides: Partial<ChatAgentStatusFrame> = {}
): ChatAgentStatusFrame => ({
  workspaceId: ChatWorkspaceId.make("chws_mine"),
  conversationId,
  threadRootId: root,
  memberId: ExternalId.make("UBOT"),
  status: "is thinking...",
  loadingMessages: [],
  displayName: null,
  session: false,
  eventAt: NOW,
  ...overrides,
});

const seen = (...frames: readonly ChatAgentStatusFrame[]) =>
  frames.reduce<readonly AgentStatusEntry[]>(
    (entries, next) => withAgentStatus(entries, next, NOW),
    []
  );

const live = (entries: readonly AgentStatusEntry[], latestReplyAt = 0) =>
  agentsIn(entries, conversationId, root, latestReplyAt, NOW);

describe("agent status", () => {
  test("a new status replaces the agent's last one, and two agents stay apart", () => {
    const entries = seen(
      frame({ status: "is reading" }),
      frame({ status: "is writing", eventAt: NOW + 1 }),
      frame({ memberId: ExternalId.make("UOTHER") })
    );
    expect(live(entries).map((entry) => entry.status)).toEqual([
      "is writing",
      "is thinking...",
    ]);
  });

  test("an empty status clears only that agent", () => {
    const entries = seen(
      frame(),
      frame({ memberId: ExternalId.make("UOTHER") }),
      frame({ status: "", eventAt: NOW + 1 })
    );
    expect(live(entries).map((entry) => entry.memberId)).toEqual([
      ExternalId.make("UOTHER"),
    ]);
  });

  test("a frame older than the one shown is ignored", () => {
    const entries = seen(
      frame({ status: "is new", eventAt: NOW + 5 }),
      frame({ status: "is old", eventAt: NOW })
    );
    expect(live(entries).map((entry) => entry.status)).toEqual(["is new"]);
  });

  test("a later reply hides a status, and a status after it shows again", () => {
    const entries = seen(frame());
    expect(live(entries, NOW + 1)).toEqual([]);
    expect(live(entries, NOW - 1)).toHaveLength(1);
  });

  test("a reply never hides a session agent", () => {
    expect(live(seen(frame({ session: true })), NOW + 1)).toHaveLength(1);
  });

  test("a status expires after 2 minutes, a session after an hour", () => {
    expect(nextAgentExpiry(seen(frame()), NOW)).toBe(NOW + TWO_MINUTES);
    expect(nextAgentExpiry(seen(frame({ session: true })), NOW)).toBe(
      NOW + ONE_HOUR
    );
    expect(
      agentsIn(seen(frame()), conversationId, root, 0, NOW + TWO_MINUTES)
    ).toEqual([]);
    expect(nextAgentExpiry([], NOW)).toBeNull();
  });

  test("text: rotating messages, then the status, then the plain fallback", () => {
    const [entry] = seen(frame({ loadingMessages: ["Reading", "Writing"] }));
    const [plain] = seen(frame());
    const [capital] = seen(frame({ status: "Thinking..." }));
    const [session] = seen(frame({ session: true, status: "is typing..." }));
    expect(entry && agentStatusLines(entry, "Autumn")).toEqual([
      "Reading",
      "Writing",
    ]);
    expect(plain && agentStatusLines(plain, "Autumn")).toEqual([
      "Autumn is thinking...",
    ]);
    expect(capital && agentStatusLines(capital, "Autumn")).toEqual([
      "Thinking...",
    ]);
    expect(session && agentStatusLines(session, "Autumn")).toEqual([
      "Autumn is working",
    ]);
  });
});
