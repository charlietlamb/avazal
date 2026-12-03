import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { conversationChanges } from "../../src/mapping/conversations/conversation";
import { memberChanges } from "../../src/mapping/member";
import { emojiChanges } from "../../src/mapping/rich-text/emoji";
import { tsToDate } from "../../src/mapping/ts";
import { SlackConversation } from "../../src/schemas/conversation";
import { SlackUser } from "../../src/schemas/user";

const id = (value: string) => ExternalId.make(value);
const SELF = id("U0CBNGCUAKY");
const AT = new Date(1_792_910_000_000);
const conversation = Schema.decodeUnknownSync(SlackConversation);
const user = Schema.decodeUnknownSync(SlackUser);

const fields = {
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
} as const;

describe("tsToDate", () => {
  test.each([
    ["1792885327.955019", 1_792_885_327_955],
    ["1792885341.720229", 1_792_885_341_720],
    ["1792885341.000000", 1_792_885_341_000],
    ["1792885341.9", 1_792_885_341_900],
    ["1792885341", 1_792_885_341_000],
  ])("%s", (ts, millis) => {
    expect(tsToDate(ts).getTime()).toBe(millis);
  });

  test("a value that is not a ts is an invalid date", () => {
    expect(Number.isNaN(tsToDate("soon").getTime())).toBe(true);
  });
});

describe("conversationChanges", () => {
  test("preserves the provider's general channel flag, not the name", () => {
    expect(
      conversationChanges(
        conversation({
          id: "C0RENAMED",
          name: "announcements",
          is_general: true,
        }),
        SELF,
        AT
      )[0]
    ).toMatchObject({ conversation: { isGeneral: true } });
    expect(
      conversationChanges(
        conversation({ id: "C0OTHER", name: "general", is_general: false }),
        SELF,
        AT
      )[0]
    ).toMatchObject({ conversation: { isGeneral: false } });
  });

  test("a member channel with a read cursor, topic, restrictions and tabs", () => {
    expect(
      conversationChanges(
        conversation({
          id: "C0CBU6N0XKK",
          name: "parity",
          is_channel: true,
          is_member: true,
          is_ext_shared: true,
          topic: { value: "Ship &amp; tell" },
          purpose: { value: "" },
          last_read: "1792885327.955019",
          properties: {
            posting_restrictions: { type: ["admin"] },
            tabs: [
              { type: "files", label: "Files" },
              { type: "canvas", data: { file_id: "F0CBCANVAS" } },
              { type: "workflows", label: "Workflows" },
            ],
          },
        }),
        SELF,
        AT
      )
    ).toEqual([
      {
        _tag: "ConversationUpserted",
        conversation: {
          ...fields,
          externalId: id("C0CBU6N0XKK"),
          kind: "channel",
          name: "parity",
          topic: "Ship & tell",
          shared: "external",
          postingRestricted: true,
          tabs: [
            { kind: "files", label: "Files", fileId: null },
            { kind: "canvas", label: "", fileId: id("F0CBCANVAS") },
          ],
        },
      },
      {
        _tag: "MembershipSet",
        conversationId: id("C0CBU6N0XKK"),
        memberId: SELF,
        state: "joined",
        at: AT,
      },
      {
        _tag: "ReadCursorSet",
        conversationId: id("C0CBU6N0XKK"),
        memberId: SELF,
        messageId: id("1792885327.955019"),
        at: new Date(1_792_885_327_955),
        rewind: false,
      },
    ]);
  });

  test("a channel we are not in, never read", () => {
    expect(
      conversationChanges(
        conversation({
          id: "C0CBPUBLIC",
          name: "random",
          is_member: false,
          is_pending_ext_shared: true,
          last_read: "0000000000.000000",
        }),
        SELF,
        AT
      )
    ).toEqual([
      {
        _tag: "ConversationUpserted",
        conversation: {
          ...fields,
          externalId: id("C0CBPUBLIC"),
          kind: "channel",
          name: "random",
          shared: "pending",
        },
      },
      {
        _tag: "MembershipSet",
        conversationId: id("C0CBPUBLIC"),
        memberId: SELF,
        state: "left",
        at: AT,
      },
    ]);
  });

  test.each([
    [{ is_ext_shared: true, is_shared: true }, "external"],
    [{ is_private: true }, "none"],
  ] as const)("Slack's not-a-member answer leaves %#", (shape, shared) => {
    const changes = conversationChanges(
      conversation({ id: "C0CBNOTIN", name: "x", is_member: false, ...shape }),
      SELF,
      AT
    );
    expect(changes.at(0)).toMatchObject({
      _tag: "ConversationUpserted",
      conversation: { shared },
    });
    expect(changes.slice(1)).toEqual([
      {
        _tag: "MembershipSet",
        conversationId: id("C0CBNOTIN"),
        memberId: SELF,
        state: "left",
        at: AT,
      },
    ]);
  });

  test("no membership answer changes nothing", () => {
    expect(
      conversationChanges(
        conversation({ id: "C0CBUNSURE", name: "x" }),
        SELF,
        AT
      ).map((change) => change._tag)
    ).toEqual(["ConversationUpserted"]);
  });

  test.each([
    [
      { is_im: true, user: "U0CBQ8M13UN", is_open: false },
      "dm",
      "U0CBQ8M13UN",
      true,
    ],
    [{ is_im: true, user: "U0CBNGCUAKY" }, "self", "U0CBNGCUAKY", undefined],
    [
      { is_mpim: true, name: "mpdm-a--b-1", is_open: true },
      "group",
      null,
      false,
    ],
  ] as const)("direct conversation %#", (shape, kind, dmMemberId, closed) => {
    const [upserted, joined] = conversationChanges(
      conversation({ id: "D0CBDIRECT", ...shape }),
      SELF,
      AT
    );
    expect(upserted).toEqual({
      _tag: "ConversationUpserted",
      conversation: {
        ...fields,
        externalId: id("D0CBDIRECT"),
        kind,
        name: null,
        dmMemberId: dmMemberId === null ? null : id(dmMemberId),
      },
    });
    expect(joined).toEqual({
      _tag: "MembershipSet",
      conversationId: id("D0CBDIRECT"),
      memberId: SELF,
      state: "joined",
      ...(closed === undefined ? {} : { closed }),
      at: AT,
    });
  });

  test("a private channel", () => {
    const [upserted] = conversationChanges(
      conversation({
        id: "C0CBU6V93RP",
        name: "parity-private",
        is_private: true,
        is_archived: true,
      }),
      SELF,
      AT
    );
    expect(upserted).toEqual({
      _tag: "ConversationUpserted",
      conversation: {
        ...fields,
        externalId: id("C0CBU6V93RP"),
        kind: "private",
        name: "parity-private",
        archived: true,
      },
    });
  });
});

describe("memberChanges", () => {
  const member = (raw: unknown) => {
    const [change] = memberChanges(user(raw));
    return change?._tag === "MemberUpserted" ? change.member : null;
  };

  test.each([
    [{ id: "USLACKBOT", is_bot: false }, "system"],
    [{ id: "U0CBBOT", is_bot: true }, "bot"],
    [{ id: "U0CBAPP", is_app_user: true }, "app"],
    [{ id: "U0CBPERSON" }, "person"],
  ] as const)("kind %#", (raw, kind) => {
    expect(member(raw)?.kind).toBe(kind);
  });

  test("a full profile", () => {
    expect(
      member({
        id: "U0CBQ8M13UN",
        team_id: "T0CB9435L4X",
        name: "maya",
        real_name: "Maya Chen",
        tz: "Europe/London",
        is_owner: true,
        is_ultra_restricted: true,
        deleted: true,
        profile: {
          display_name: "Maya",
          title: "Design lead",
          email: "maya@example.com",
          image_72: "https://avatars.slack-edge.com/maya_72.png",
          pronouns: "she/her",
          status_text: "",
          status_emoji: ":palm_tree:",
          status_expiration: 1_792_913_600,
          fields: {
            Xf01: { value: "Lisbon", label: "Office" },
            Xf02: { value: "https://x", alt: "Portfolio", label: "Site" },
            Xf03: { value: "no label" },
          },
        },
      })
    ).toEqual({
      externalId: id("U0CBQ8M13UN"),
      orgExternalId: id("T0CB9435L4X"),
      kind: "person",
      name: "Maya Chen",
      displayName: "Maya",
      title: "Design lead",
      email: "maya@example.com",
      avatarUrl: "https://avatars.slack-edge.com/maya_72.png",
      avatarImages: [
        { url: "https://avatars.slack-edge.com/maya_72.png", width: 72 },
      ],
      timeZone: "Europe/London",
      pronouns: "she/her",
      fields: [
        { label: "Office", value: "Lisbon" },
        { label: "Site", value: "Portfolio" },
      ],
      status: {
        emoji: ":palm_tree:",
        text: "",
        expiresAt: new Date(1_792_913_600_000),
      },
      deleted: true,
      guest: true,
      admin: true,
    });
  });

  const UPLOAD = "https://avatars.slack-edge.com/2026-10-23/1239_ba81f5ce";
  const uploaded = (sizes: readonly (number | "original")[]) =>
    Object.fromEntries(
      sizes.map((size) => [`image_${size}`, `${UPLOAD}_${size}.png`])
    );
  const GRAVATAR = "https://secure.gravatar.com/avatar/52bd30b6.jpg";
  const gravatar = Object.fromEntries(
    [24, 32, 48, 72, 192, 512].map((size) => [
      `image_${size}`,
      `${GRAVATAR}?s=${size}&d=https%3A%2F%2Fa.slack-edge.com%2Fava_0010-${size}.png`,
    ])
  );
  const widths = (raw: Parameters<typeof member>[0]) =>
    member(raw)?.avatarImages.map(({ url, width }) => [width, url]);

  test("an uploaded photo keeps every size up to 1024 and the small url", () => {
    const raw = {
      id: "U0CBQ8M13UN",
      profile: uploaded([24, 32, 48, 72, 192, 512, 1024, "original"]),
    };
    expect(member(raw)?.avatarUrl).toBe(`${UPLOAD}_192.png`);
    expect(widths(raw)).toEqual([
      [72, `${UPLOAD}_72.png`],
      [192, `${UPLOAD}_192.png`],
      [512, `${UPLOAD}_512.png`],
      [1024, `${UPLOAD}_1024.png`],
    ]);
  });

  test("an upload smaller than 1024 uses its original as the largest size", () => {
    expect(
      widths({
        id: "U0CBSMALL",
        profile: uploaded([24, 72, 192, 512, "original"]),
      })
    ).toEqual([
      [72, `${UPLOAD}_72.png`],
      [192, `${UPLOAD}_192.png`],
      [512, `${UPLOAD}_512.png`],
      [1024, `${UPLOAD}_original.png`],
    ]);
  });

  test("a default gravatar and a bot stop at 512", () => {
    for (const raw of [
      { id: "U0CBM391DGD", profile: gravatar },
      { id: "U0CBQCDCYVC", is_bot: true, profile: gravatar },
    ]) {
      expect(widths(raw)?.at(-1)).toEqual([512, gravatar.image_512]);
      expect(member(raw)?.avatarUrl).toBe(gravatar.image_192);
    }
  });

  test("an external Slack Connect user keeps their sizes", () => {
    expect(
      member({
        id: "U0EXTERNAL",
        team_id: "T0NORTHWIND",
        profile: { team: "T0NORTHWIND", ...uploaded([72, 192, 1024]) },
      })
    ).toMatchObject({
      orgExternalId: id("T0NORTHWIND"),
      avatarImages: [
        { width: 72 },
        { width: 192 },
        { url: `${UPLOAD}_1024.png`, width: 1024 },
      ],
    });
  });

  test("a bare user falls back to its id for the name", () => {
    expect(member({ id: "U0CBBARE" })).toMatchObject({
      name: "U0CBBARE",
      avatarUrl: null,
      avatarImages: [],
      status: null,
    });
    expect(memberChanges(user({ id: "" }))).toEqual([]);
  });
});

describe("emojiChanges", () => {
  test("urls and aliases", () => {
    expect(
      emojiChanges({
        autumn: "https://emoji.slack-edge.com/T0CB9435L4X/autumn/1.png",
        shipit: "alias:squirrel",
      })
    ).toEqual([
      {
        _tag: "EmojiChanged",
        added: [
          {
            name: "autumn",
            url: "https://emoji.slack-edge.com/T0CB9435L4X/autumn/1.png",
            aliasFor: null,
          },
          { name: "shipit", url: null, aliasFor: "squirrel" },
        ],
        removed: [],
      },
    ]);
  });
});
