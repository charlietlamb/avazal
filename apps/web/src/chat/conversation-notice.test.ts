import { describe, expect, test } from "bun:test";
import type { ChatOrg } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import { conversationNotice, listNames } from "@/chat/conversation-notice";

const org = (id: string, name: string): ChatOrg => ({
  externalId: ExternalId.make(id),
  name,
  domain: null,
  iconUrl: null,
  isHome: false,
});

const northwind = org("E0NORTHWIND", "Northwind");
const harbor = org("E0HARBOR", "Harbor");
const channel = { dmMemberId: null, shared: "none" } as const;

describe("conversationNotice", () => {
  test("internal channels and DMs have no notice", () => {
    expect(
      conversationNotice({
        conversation: channel,
        dm: null,
        home: "Autumn",
        shared: null,
      })
    ).toBeNull();
    expect(
      conversationNotice({
        conversation: { dmMemberId: ExternalId.make("U0MAYA"), shared: "none" },
        dm: { name: "Maya", org: null },
        home: "Autumn",
        shared: null,
      })
    ).toBeNull();
  });

  test("external DMs name the person, their org and ours", () => {
    expect(
      conversationNotice({
        conversation: {
          dmMemberId: ExternalId.make("U0JONAS"),
          shared: "none",
        },
        dm: { name: "Jonas", org: northwind },
        home: "Autumn",
        shared: null,
      })
    ).toEqual({
      kind: "external",
      text: "Jonas is from Northwind, outside Autumn. Keep anything internal out of this DM.",
    });
  });

  test("shared channels count the outside people once members load", () => {
    const shared = { ...channel, shared: "external" } as const;
    expect(
      conversationNotice({
        conversation: shared,
        dm: null,
        home: "Autumn",
        shared: null,
      })
    ).toEqual({ kind: "shared", text: "" });
    expect(
      conversationNotice({
        conversation: shared,
        dm: null,
        home: "Autumn",
        shared: { orgs: [northwind], people: 4 },
      })?.text
    ).toBe(
      "Shared with Northwind. 4 people from their org can read everything here."
    );
  });

  test("pending shares wait for the other company", () => {
    expect(
      conversationNotice({
        conversation: { ...channel, shared: "pending" },
        dm: null,
        home: "Autumn",
        shared: { orgs: [harbor], people: 0 },
      })?.text
    ).toBe(
      "Waiting for Harbor to accept. They'll see everything sent here once they join."
    );
  });
});

describe("listNames", () => {
  test("joins with commas and a final and", () => {
    expect(listNames(["A", "B", "C"])).toBe("A, B and C");
    expect(listNames(["A"])).toBe("A");
    expect(listNames([])).toBe("");
  });
});
