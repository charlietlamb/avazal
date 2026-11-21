import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { membersById } from "@/chat/directory/chat-directory";
import {
  liveHuddleText,
  membershipSummary,
  type SystemPart,
  systemParts,
  systemSubject,
} from "@/chat/messages/system-text";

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
  avatarImages: [],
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

const read = (parts: readonly SystemPart[]) =>
  parts.map((part) => part.text).join("");

describe("systemParts", () => {
  test("a tombstone reads as a deleted message", () => {
    expect(
      read(
        systemParts({ _tag: "tombstone" }, "Slackbot", "design", members, "x")
      )
    ).toBe("This message was deleted.");
  });

  test("joins name the channel", () => {
    expect(
      read(
        systemParts(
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
      )
    ).toBe("Sarah Kim joined #design");
  });

  test("a rename marks who did it and both channel names", () => {
    expect(
      systemParts(
        { _tag: "renamed", oldName: "product-design", name: "design" },
        "Maya Chen",
        "design",
        members,
        ""
      )
    ).toEqual([
      { kind: "subject", text: "Maya Chen" },
      { kind: "text", text: " renamed the channel from " },
      { kind: "value", text: "#product-design" },
      { kind: "text", text: " to " },
      { kind: "value", text: "#design" },
    ]);
  });

  test("a finished huddle lists people and minutes", () => {
    expect(
      read(
        systemParts(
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
      )
    ).toBe("A huddle happened · 14 min · Maya, Daniel and Sarah");
  });

  test("a live huddle says who is in it", () => {
    const ids = (...names: string[]) => names.map((id) => ExternalId.make(id));
    expect(liveHuddleText(ids("U0MAYA", "U0DANIEL", "U0SARAH"), members)).toBe(
      "Huddle started. Maya, Daniel and Sarah are in it."
    );
    expect(liveHuddleText(ids("U0MAYA"), members)).toBe(
      "Huddle started. Maya is in it."
    );
    expect(liveHuddleText([], members)).toBe("Huddle started.");
  });
});

describe("membershipSummary", () => {
  const sarah = ExternalId.make("U0SARAH");
  const maya = ExternalId.make("U0MAYA");
  const daniel = ExternalId.make("U0DANIEL");

  test("names one person in full", () => {
    expect(
      membershipSummary([{ memberId: sarah, joined: false }], members)
    ).toEqual({ subject: "Sarah Kim", verb: "left" });
  });

  test("lists a short run by first name", () => {
    expect(
      membershipSummary(
        [
          { memberId: maya, joined: true },
          { memberId: daniel, joined: true },
        ],
        members
      )
    ).toEqual({ subject: "Maya and Daniel", verb: "joined" });
  });

  test("counts the rest of a long run", () => {
    const extra = ["U0A", "U0B"].map((id) => ({
      memberId: ExternalId.make(id),
      joined: true,
    }));
    expect(
      membershipSummary(
        [
          { memberId: maya, joined: true },
          { memberId: daniel, joined: true },
          ...extra,
        ],
        members
      )
    ).toEqual({ subject: "Maya, Daniel and 2 others", verb: "joined" });
  });

  test("leads with joins and counts leaves", () => {
    expect(
      membershipSummary(
        [
          { memberId: maya, joined: true },
          { memberId: daniel, joined: true },
          { memberId: sarah, joined: false },
        ],
        members
      )
    ).toEqual({ subject: "Maya and Daniel", verb: "joined, 1 left" });
  });
});
