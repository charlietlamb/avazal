import { describe, expect, test } from "bun:test";
import { person } from "@avazal/fixtures/chat-board-builders";
import type { Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { HuddleEntry } from "@avazal/schema/chat/surfaces";
import { membersById } from "@/chat/directory/chat-directory";
import {
  durationLabel,
  huddleDay,
  liveLine,
  participantsLine,
} from "@/chat/messages/huddle-text";

const id = ExternalId.make;

const member = (externalId: string, name: string): Member => ({
  workspaceId: ChatWorkspaceId.make("chws_1"),
  ...person(externalId, name, "Title"),
});

const members = membersById([
  member("U1", "Daniel Ortiz"),
  member("U2", "Priya Raman"),
  member("U3", "Tom Becker"),
]);

describe("participantsLine", () => {
  test("names others and ends with you", () => {
    expect(
      participantsLine(
        [id("U1"), id("ME"), id("U2"), id("U3")],
        id("ME"),
        members
      )
    ).toBe("Daniel Ortiz, Priya Raman, Tom Becker and you");
  });

  test("without you, the last two join with and", () => {
    expect(participantsLine([id("U1"), id("U2")], id("ME"), members)).toBe(
      "Daniel Ortiz and Priya Raman"
    );
    expect(participantsLine([id("U1")], null, members)).toBe("Daniel Ortiz");
  });
});

describe("durations", () => {
  const start = new Date("2026-10-21T10:00:00Z");
  const after = (minutes: number) =>
    new Date(start.getTime() + minutes * 60_000);

  test("minutes, then hours and minutes", () => {
    expect(durationLabel(start, after(32))).toBe("32 min");
    expect(durationLabel(start, after(0))).toBe("1 min");
    expect(durationLabel(start, after(60))).toBe("1 h");
    expect(durationLabel(start, after(95))).toBe("1 h 35 min");
  });

  test("live line names people by first name and counts thread messages", () => {
    const entry: HuddleEntry = {
      conversationId: ConversationId.make("chcv_1"),
      messageId: id("1.0"),
      startedAt: start,
      endedAt: null,
      memberIds: [id("U1"), id("U2"), id("U3")],
      notesFileId: null,
      replyCount: 4,
      join: null,
    };
    expect(liveLine(entry, null, members)).toBe(
      "Daniel, Priya and Tom · 4 messages in thread"
    );
    expect(
      liveLine(
        { ...entry, memberIds: [id("U1"), id("ME")], replyCount: 1 },
        id("ME"),
        members
      )
    ).toBe("Daniel and you · 1 message in thread");
    expect(
      liveLine(
        { ...entry, memberIds: [id("U1")], replyCount: 0 },
        null,
        members
      )
    ).toBe("Daniel");
  });
});

test("huddleDay shows the clock today and the day otherwise", () => {
  const now = new Date("2026-10-21T15:00:00");
  expect(huddleDay(new Date("2026-10-21T11:00:00"), now)).toBe(
    "Today 11:00 AM"
  );
  expect(huddleDay(new Date("2026-10-20T11:00:00"), now)).toBe("Yesterday");
  expect(huddleDay(new Date("2026-10-13T11:00:00"), now)).toBe("13 Oct");
});
