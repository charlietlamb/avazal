import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { membersById } from "@/chat/chat-directory";
import { systemSubject, systemText } from "@/chat/system-text";

const person = (id: string, name: string) => ({
  workspaceId: ChatWorkspaceId.make("chws_a"),
  externalId: ExternalId.make(id),
  orgExternalId: null,
  kind: "person" as const,
  name,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const members = membersById([
  person("U0SARAH", "Sarah Kim"),
  person("U0MAYA", "Maya Chen"),
  person("U0DANIEL", "Daniel Ortiz"),
]);

describe("systemSubject", () => {
  const author = {
    _tag: "Member" as const,
    memberId: ExternalId.make("U0SARAH"),
  };

  test("a join or leave is about the person who moved", () => {
    expect(
      systemSubject(
        {
          _tag: "joined",
          memberId: ExternalId.make("U0MAYA"),
          inviterId: null,
        },
        author
      )
    ).toBe(ExternalId.make("U0MAYA"));
  });

  test("a topic or rename is about the author", () => {
    expect(systemSubject({ _tag: "topic", topic: "Q4" }, author)).toBe(
      ExternalId.make("U0SARAH")
    );
  });

  test("huddles and app authors have no single subject", () => {
    expect(
      systemSubject(
        {
          _tag: "huddle",
          startedAt: new Date(0),
          endedAt: null,
          memberIds: [],
        },
        author
      )
    ).toBeNull();
    expect(systemSubject({ _tag: "archived" }, { _tag: "Unknown" })).toBeNull();
  });
});

describe("systemText", () => {
  test("a tombstone reads as a deleted message", () => {
    expect(
      systemText({ _tag: "tombstone" }, "Slackbot", "design", members, "x")
    ).toBe("This message was deleted.");
  });

  test("joins name the channel", () => {
    expect(
      systemText(
        {
          _tag: "joined",
          memberId: ExternalId.make("U0SARAH"),
          inviterId: null,
        },
        "Sarah Kim",
        "design",
        members,
        ""
      )
    ).toBe("Sarah Kim joined #design");
  });

  test("a finished huddle lists people and minutes", () => {
    expect(
      systemText(
        {
          _tag: "huddle",
          startedAt: new Date("2026-10-25T09:51:00Z"),
          endedAt: new Date("2026-10-25T10:05:00Z"),
          memberIds: ["U0MAYA", "U0DANIEL", "U0SARAH"].map((id) =>
            ExternalId.make(id)
          ),
        },
        "Maya Chen",
        "design",
        members,
        ""
      )
    ).toBe("A huddle happened · 14 min · Maya, Daniel and Sarah");
  });
});
