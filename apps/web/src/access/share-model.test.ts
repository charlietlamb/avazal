import { describe, expect, test } from "bun:test";
import { type Grant, GrantList } from "@avazal/schema/access/api";
import type { GrantId } from "@avazal/schema/access/ids";
import { ConversationId } from "@avazal/schema/chat/ids";
import { ContactId } from "@avazal/schema/contacts/contacts";
import { UserId } from "@avazal/schema/principal";
import { QueryClient } from "@tanstack/react-query";
import { DateTime, Schema } from "effect";
import type { ShareBackend, ShareCandidates } from "@/access/share-api";
import { levelCopy, levelsOf } from "@/access/share-levels";
import { grantsQuery, refreshSharedGrants } from "@/access/share-queries";
import {
  audienceDetail,
  granteeKey,
  granteeLabel,
  recipientOptions,
} from "@/access/share-recipients";
import {
  accessSummary,
  receivedText,
  sharedText,
} from "@/access/share-summary";

const candidates: ShareCandidates = {
  me: UserId.make("u-charlie"),
  organization: { name: "Autumn", size: 23 },
  people: [
    {
      userId: UserId.make("u-charlie"),
      name: "Charlie Lamb",
      email: "charlie@a.com",
      image: null,
    },
    {
      userId: UserId.make("u-cushla"),
      name: "Cushla Byrne",
      email: "cushla@a.com",
      image: null,
    },
    {
      userId: UserId.make("u-priya"),
      name: "Priya Raman",
      email: "priya@a.com",
      image: null,
    },
  ],
  channels: [
    {
      conversationId: ConversationId.make("chcv_cs"),
      name: "customer-success",
      memberCount: 14,
      external: false,
    },
    {
      conversationId: ConversationId.make("chcv_mint"),
      name: "customers-mintlify",
      memberCount: 9,
      external: true,
    },
    {
      conversationId: ConversationId.make("chcv_support"),
      name: "support",
      memberCount: 1,
      external: false,
    },
  ],
};

const grant = (id: GrantId, to: Grant["to"]): Grant => ({
  id,
  ref: { _tag: "MailThread", id: "mthr_1" },
  to,
  level: "view",
  sharedBy: null,
  createdAt: DateTime.unsafeMake(0),
  card: null,
});

const csGrant = grant("grt_1", {
  _tag: "Conversation",
  conversationId: ConversationId.make("chcv_cs"),
  name: "customer-success",
  kind: "channel",
  memberCount: 14,
});

const priyaGrant = grant("grt_2", {
  _tag: "Person",
  userId: UserId.make("u-priya"),
  name: "Priya Raman",
  email: "priya@a.com",
  image: null,
});

const everyoneGrant = grant("grt_3", {
  _tag: "Organization",
  name: "Autumn",
  memberCount: 23,
});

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
    expect(granteeKey({ _tag: "Person", userId: UserId.make("u1") })).toBe(
      "person:u1"
    );
    expect(granteeKey({ _tag: "Organization" })).toBe("organization");
  });

  test("only mail threads have a reply level", () => {
    expect(levelsOf({ _tag: "MailThread", id: "mthr_t" })).toEqual([
      "view",
      "reply",
      "manage",
    ]);
    expect(levelsOf({ _tag: "Contact", id: ContactId.make("cnt_c") })).toEqual([
      "view",
      "manage",
    ]);
    expect(
      levelCopy({ _tag: "CalendarEvent", id: "cevt_e" }, "view").detail
    ).toBe("See the event");
  });
});

describe("accessSummary", () => {
  const list = (grants: readonly Grant[], canShare = true): GrantList => ({
    access: { level: canShare ? "manage" : "reply", canShare },
    grants,
  });

  test("a sharer with no grants sees it as private", () => {
    expect(accessSummary(list([]), "u-charlie")).toEqual({ kind: "private" });
  });

  test("a sharer sees who it is shared with", () => {
    const summary = accessSummary(
      list([csGrant, priyaGrant, everyoneGrant]),
      "u-charlie"
    );
    expect(summary.kind).toBe("shared");
    expect(summary.kind === "shared" && sharedText(summary.grants)).toBe(
      "Shared with #customer-success and 2 others"
    );
    expect(sharedText([csGrant])).toBe("Shared with #customer-success");
  });

  test("someone who can't share sees who shared it with them and their level", () => {
    const mine = {
      ...priyaGrant,
      sharedBy: { userId: UserId.make("u-charlie"), name: "Charlie Lamb" },
    };
    const summary = accessSummary(list([csGrant, mine], false), "u-priya");
    expect(summary).toEqual({
      kind: "received",
      sharedBy: "Charlie Lamb",
      level: "reply",
    });
    expect(summary.kind === "received" && receivedText(summary.sharedBy)).toBe(
      "Shared with you by Charlie Lamb"
    );
  });

  test("access through a channel has no named sharer", () => {
    expect(accessSummary(list([csGrant], false), "u-priya")).toMatchObject({
      sharedBy: null,
    });
    expect(receivedText(null)).toBe("Shared with you");
  });
});

describe("grant rows", () => {
  test("the workspace grant reads as everyone at the organisation", () => {
    expect(sharedText([everyoneGrant])).toBe("Shared with Everyone at Autumn");
  });

  test("each audience describes itself", () => {
    expect(audienceDetail(priyaGrant.to)).toBe("priya@a.com");
    expect(audienceDetail(csGrant.to)).toBe("14 members");
    expect(audienceDetail(everyoneGrant.to)).toBe(
      "All 23 members of your workspace"
    );
  });

  test("decodes the A2.2 GrantList wire shape", () => {
    const decoded = Schema.decodeUnknownSync(GrantList)({
      access: { level: "manage", canShare: true },
      grants: [
        {
          id: "grt_1",
          ref: { _tag: "MailThread", id: "mthr_1" },
          to: {
            _tag: "Conversation",
            conversationId: "chcv_1",
            name: "support",
            kind: "channel",
            memberCount: 31,
          },
          level: "view",
          sharedBy: null,
          createdAt: "2026-11-29T17:00:00.000Z",
          card: { url: "https://slack.com/archives/C1/p1" },
        },
      ],
    });
    expect(decoded.grants[0]?.to.name).toBe("support");
    expect(decoded.grants[0]?.card?.url).toBe(
      "https://slack.com/archives/C1/p1"
    );
  });
});

describe("shared.changed", () => {
  const cached = (client: QueryClient, id: ContactId) => {
    const { queryKey } = grantsQuery({} as ShareBackend, {
      _tag: "Contact",
      id,
    });
    client.setQueryData(queryKey, {
      access: { level: "view", canShare: false },
      grants: [],
    });
    return () => client.getQueryState(queryKey)?.isInvalidated;
  };

  test("refreshes only the grants of the object that changed", () => {
    const client = new QueryClient();
    const changed = cached(client, ContactId.make("cnt_1"));
    const other = cached(client, ContactId.make("cnt_2"));
    refreshSharedGrants(
      client,
      JSON.stringify({ kind: "Contact", id: "cnt_1" })
    );
    expect(changed()).toBe(true);
    expect(other()).toBe(false);
  });

  test("ignores an event it can't read", () => {
    const client = new QueryClient();
    const changed = cached(client, ContactId.make("cnt_1"));
    refreshSharedGrants(client, "not json");
    expect(changed()).toBe(false);
  });
});
