import { describe, expect, test } from "bun:test";
import type { Grant, GrantList, ShareCandidates } from "@/access/share-api";
import { levelCopy, levelsOf } from "@/access/share-levels";
import {
  granteeKey,
  granteeLabel,
  recipientOptions,
} from "@/access/share-recipients";
import { accessSummary, sharedText } from "@/access/share-summary";

const candidates: ShareCandidates = {
  me: "u-charlie",
  organization: { name: "Autumn", size: 23 },
  people: [
    {
      userId: "u-charlie",
      name: "Charlie Lamb",
      email: "charlie@a.com",
      image: null,
    },
    {
      userId: "u-cushla",
      name: "Cushla Byrne",
      email: "cushla@a.com",
      image: null,
    },
    {
      userId: "u-priya",
      name: "Priya Raman",
      email: "priya@a.com",
      image: null,
    },
  ],
  channels: [
    {
      conversationId: "c-cs",
      name: "customer-success",
      memberCount: 14,
      external: false,
    },
    {
      conversationId: "c-mint",
      name: "customers-mintlify",
      memberCount: 9,
      external: true,
    },
    {
      conversationId: "c-support",
      name: "support",
      memberCount: 1,
      external: false,
    },
  ],
};

const grant = (id: string, to: Grant["to"], name: string): Grant => ({
  id,
  to,
  level: "view",
  name,
  detail: "",
});

const csGrant = grant(
  "g1",
  { _tag: "Conversation", conversationId: "c-cs" },
  "customer-success"
);

describe("recipientOptions", () => {
  test("an empty query shows nothing", () => {
    expect(recipientOptions("  ", candidates, [])).toEqual([]);
  });

  test("channels come first, then people, and existing grantees are marked", () => {
    const options = recipientOptions("cus", candidates, [csGrant]);
    expect(options.map((option) => option.recipient.name)).toEqual([
      "customer-success",
      "customers-mintlify",
      "Cushla Byrne",
    ]);
    expect(options.map((option) => option.granted)).toEqual([
      true,
      false,
      false,
    ]);
    expect(options[1]?.recipient.detail).toBe("Slack Connect");
  });

  test("the viewer never appears as a recipient", () => {
    const names = recipientOptions("charlie", candidates, []).map(
      (option) => option.recipient.name
    );
    expect(names).not.toContain("Charlie Lamb");
  });

  test("the whole workspace is offered last", () => {
    const options = recipientOptions("every", candidates, []);
    expect(options.at(-1)?.recipient).toMatchObject({
      key: "organization",
      name: "Autumn",
      detail: "23 people",
    });
  });

  test("member counts are pluralised", () => {
    expect(
      recipientOptions("support", candidates, [])[0]?.recipient.detail
    ).toBe("1 member");
  });
});

describe("labels", () => {
  test("channels read with a hash, people by name", () => {
    const [channel, person] = [
      recipientOptions("support", candidates, [])[0],
      recipientOptions("priya", candidates, [])[0],
    ];
    expect(
      channel && granteeLabel(channel.recipient.to, channel.recipient.name)
    ).toBe("#support");
    expect(
      person && granteeLabel(person.recipient.to, person.recipient.name)
    ).toBe("Priya Raman");
  });

  test("grantee keys are stable per grantee", () => {
    expect(granteeKey({ _tag: "Person", userId: "u1" })).toBe("person:u1");
    expect(granteeKey({ _tag: "Organization" })).toBe("organization");
  });

  test("only mail threads have a reply level", () => {
    expect(levelsOf({ _tag: "MailThread", id: "t" })).toEqual([
      "view",
      "reply",
      "manage",
    ]);
    expect(levelsOf({ _tag: "Contact", id: "c" })).toEqual(["view", "manage"]);
    expect(levelCopy({ _tag: "CalendarEvent", id: "e" }, "view").detail).toBe(
      "See the event"
    );
  });
});

describe("accessSummary", () => {
  const list = (grants: readonly Grant[], me = "u-charlie"): GrantList => ({
    owner: {
      userId: "u-charlie",
      name: "Charlie Lamb",
      email: "charlie@a.com",
    },
    viewer: { userId: me, level: "manage", canShare: true },
    grants,
  });

  test("an owner with no grants sees it as private", () => {
    expect(accessSummary(list([]))).toEqual({ kind: "private" });
  });

  test("an owner sees who it is shared with", () => {
    const priya = grant(
      "g2",
      { _tag: "Person", userId: "u-priya" },
      "Priya Raman"
    );
    const everyone = grant("g3", { _tag: "Organization" }, "Autumn");
    const summary = accessSummary(list([csGrant, priya, everyone]));
    expect(summary.kind).toBe("shared");
    expect(summary.kind === "shared" && sharedText(summary.grants)).toBe(
      "Shared with #customer-success and 2 others"
    );
    expect(sharedText([csGrant])).toBe("Shared with #customer-success");
  });

  test("anyone else sees who shared it and their level", () => {
    expect(accessSummary(list([csGrant], "u-priya"))).toEqual({
      kind: "received",
      owner: {
        userId: "u-charlie",
        name: "Charlie Lamb",
        email: "charlie@a.com",
      },
      level: "manage",
    });
  });
});

test("the workspace grant reads as everyone at the organisation", () => {
  expect(sharedText([grant("g4", { _tag: "Organization" }, "Autumn")])).toBe(
    "Shared with Everyone at Autumn"
  );
});
