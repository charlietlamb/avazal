import { describe, expect, test } from "bun:test";
import type { Presence } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  EMPTY_REALTIME,
  nextTypingExpiry,
  presenceKey,
  presenceLook,
  presenceNotes,
  typingIn,
  typingLine,
  withPresences,
  withSpoken,
  withTyping,
} from "./realtime-model";

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const design = ConversationId.make("chcv_design");
const maya = ExternalId.make("U0MAYA");
const jim = ExternalId.make("U0JIM");
const now = new Date("2026-10-25T12:00:00Z");

const presence = (patch: Partial<Presence>): Presence => ({
  memberId: maya,
  state: "active",
  source: "avazal",
  inCall: false,
  dndUntil: null,
  checkedAt: now,
  ...patch,
});

const typing = (
  memberId: ExternalId,
  threadRootId: ExternalId | null = null
) => ({
  workspaceId,
  conversationId: design,
  memberId,
  threadRootId,
});

describe("typing", () => {
  test("shows for six seconds after the last signal, then expires", () => {
    const state = withTyping(EMPTY_REALTIME, typing(maya), 1000);
    expect(typingIn(state, design, null, 6999)).toEqual([maya]);
    expect(typingIn(state, design, null, 7000)).toEqual([]);
    expect(nextTypingExpiry(state, 1000)).toBe(7000);
    expect(nextTypingExpiry(state, 7000)).toBeNull();
  });

  test("a new signal from the same person extends rather than repeats", () => {
    const state = withTyping(
      withTyping(EMPTY_REALTIME, typing(maya), 1000),
      typing(maya),
      4000
    );
    expect(state.typing).toHaveLength(1);
    expect(typingIn(state, design, null, 9999)).toEqual([maya]);
  });

  test("threads and the channel stream are kept apart", () => {
    const root = ExternalId.make("1.000100");
    const state = withTyping(
      withTyping(EMPTY_REALTIME, typing(maya, root), 1000),
      typing(jim),
      1000
    );
    expect(typingIn(state, design, null, 2000)).toEqual([jim]);
    expect(typingIn(state, design, root, 2000)).toEqual([maya]);
  });

  test("a typist's message in that place clears them, nobody else", () => {
    const root = ExternalId.make("1.000100");
    const state = withTyping(
      withTyping(
        withTyping(EMPTY_REALTIME, typing(maya), 1000),
        typing(jim),
        1000
      ),
      typing(maya, root),
      1000
    );
    const spoke = withSpoken(state, {
      conversationId: design,
      threadRootId: null,
      memberId: maya,
    });
    expect(typingIn(spoke, design, null, 2000)).toEqual([jim]);
    expect(typingIn(spoke, design, root, 2000)).toEqual([maya]);
    expect(withSpoken(spoke, typing(ExternalId.make("U0ANA")))).toBe(spoke);
  });

  test("lines name one or two people, then count the others", () => {
    expect(typingLine([])).toBeNull();
    expect(typingLine(["Maya"])).toEqual({ verb: "is typing", who: "Maya" });
    expect(typingLine(["Maya", "Jim"])).toEqual({
      verb: "are typing",
      who: "Maya and Jim",
    });
    expect(typingLine(["Maya", "Jim", "Ana"])?.who).toBe(
      "Maya, Jim and 1 other"
    );
    expect(typingLine(["Maya", "Jim", "Ana", "Sam"])?.who).toBe(
      "Maya, Jim and 2 others"
    );
  });
});

describe("presence", () => {
  test("the latest merged presence replaces what we had", () => {
    const first = withPresences(EMPTY_REALTIME, workspaceId, [
      presence({ source: "provider", state: "away" }),
    ]);
    const next = withPresences(first, workspaceId, [presence({})]);
    expect(next.presences.get(presenceKey(workspaceId, maya))).toEqual(
      presence({})
    );
  });

  test("an Avazal heartbeat is a filled dot, a polled one is hollow and dated", () => {
    expect(presenceLook(presence({}), now)).toEqual({
      dot: "live",
      label: "Active",
    });
    expect(
      presenceLook(
        presence({
          source: "provider",
          checkedAt: new Date("2026-10-25T11:59:20Z"),
        }),
        now
      )
    ).toEqual({ dot: "approximate", label: "Active a minute ago" });
    expect(
      presenceLook(
        presence({
          source: "provider",
          checkedAt: new Date("2026-10-25T11:56:00Z"),
        }),
        now
      )
    ).toEqual({ dot: "approximate", label: "Active 4 minutes ago" });
    expect(
      presenceLook(presence({ source: "provider", state: "away" }), now)
    ).toEqual({ dot: "away", label: "Away" });
  });

  test("people we can't know about show nothing", () => {
    expect(presenceLook(null, now)).toBeNull();
    expect(presenceLook(presence({ state: "unknown" }), now)).toBeNull();
  });

  test("paused notifications and huddles become notes while they last", () => {
    expect(
      presenceNotes(
        presence({
          inCall: true,
          dndUntil: new Date("2026-10-25T13:00:00Z"),
        }),
        now
      )
    ).toEqual(["Notifications paused", "In a huddle"]);
    expect(
      presenceNotes(
        presence({ dndUntil: new Date("2026-10-25T11:00:00Z") }),
        now
      )
    ).toEqual([]);
  });
});
