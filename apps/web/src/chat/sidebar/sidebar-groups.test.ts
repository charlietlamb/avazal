import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
  type SidebarSectionType,
} from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import {
  newestUnreadId,
  type SidebarGroup,
  sidebarGroups,
} from "@/chat/sidebar/sidebar-groups";

const row = (
  name: string,
  overrides: Partial<Conversation> = {},
  state: Partial<Omit<SidebarRow, "conversation">> = {}
): SidebarRow => ({
  conversation: {
    id: ConversationId.make(`chcv_${name}`),
    workspaceId: ChatWorkspaceId.make("chws_one"),
    externalId: ExternalId.make(`C_${name}`),
    kind: "channel",
    name,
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
    latestMessageAt: null,
    ...overrides,
  },
  unread: 0,
  mentions: 0,
  muted: false,
  closed: false,
  ...state,
});

const section = (
  type: SidebarSectionType,
  members: readonly string[] = [],
  extra: Partial<SidebarSection> = {}
): SidebarSection => ({
  id: SidebarSectionId.make(`chss_${extra.name ?? type}`),
  type,
  name: null,
  emoji: null,
  collapsed: false,
  conversationIds: members.map((name) => ConversationId.make(`chcv_${name}`)),
  ...extra,
});

const names = (rows: readonly SidebarRow[]) =>
  rows.map((entry) => entry.conversation.name);

const layout = (groups: readonly SidebarGroup[]) =>
  groups.map((group) => [group.label, names(group.rows)]);

const byLabel = (groups: readonly SidebarGroup[], label: string) =>
  names(groups.find((group) => group.label === label)?.rows ?? []);

describe("sidebarGroups without imported sections", () => {
  const rows = [
    row("parity"),
    row("old", { archived: true }),
    row("billing"),
    row("maya", { kind: "dm" }),
  ];

  test("is today's Channels and Direct messages", () => {
    expect(layout(sidebarGroups(DEFAULT_SECTIONS, rows))).toEqual([
      ["Channels", ["billing", "parity"]],
      ["Direct messages", ["maya"]],
    ]);
  });

  test("keeps an archived channel while it is open", () => {
    expect(
      byLabel(
        sidebarGroups(DEFAULT_SECTIONS, rows, ConversationId.make("chcv_old")),
        "Channels"
      )
    ).toEqual(["billing", "old", "parity"]);
  });

  const at = (iso: string) => new Date(iso);
  const preferenceRows: readonly SidebarRow[] = [
    row("parity", { latestMessageAt: at("2026-10-21T09:00:00Z") }),
    row(
      "random",
      { latestMessageAt: at("2026-10-21T11:00:00Z") },
      { muted: true }
    ),
    row("billing", { latestMessageAt: at("2026-10-20T09:00:00Z") }),
    row("zed", { kind: "dm", latestMessageAt: at("2026-10-21T08:00:00Z") }),
    row("amy", { kind: "dm", latestMessageAt: at("2026-10-19T08:00:00Z") }),
  ];
  const title = (conversation: Conversation) => conversation.name ?? "";

  test("sorts every group by most recent message", () => {
    expect(
      layout(
        sidebarGroups(DEFAULT_SECTIONS, preferenceRows, null, {
          hideMuted: false,
          now: 0,
          show: "all",
          slack: null,
          sort: "recent",
          title,
        })
      )
    ).toEqual([
      ["Channels", ["random", "parity", "billing"]],
      ["Direct messages", ["zed", "amy"]],
    ]);
  });

  test("hides muted channels unless one is open", () => {
    const options = {
      hideMuted: true,
      now: 0,
      show: "all",
      slack: null,
      sort: "alphabetical",
      title,
    } as const;
    expect(
      byLabel(
        sidebarGroups(DEFAULT_SECTIONS, preferenceRows, null, options),
        "Channels"
      )
    ).toEqual(["billing", "parity"]);
    expect(
      byLabel(
        sidebarGroups(
          DEFAULT_SECTIONS,
          preferenceRows,
          ConversationId.make("chcv_random"),
          options
        ),
        "Channels"
      )
    ).toEqual(["billing", "parity", "random"]);
  });
});

describe("sidebarGroups with imported sections", () => {
  const sections = [
    section("stars", ["customers", "maya"]),
    section("standard", ["design", "leadership", "daniel"], { name: "Launch" }),
    section("standard", ["northwind"], { name: "Partners", collapsed: true }),
    section("channels"),
    section("direct_messages"),
  ];
  const rows = [
    row("general"),
    row("eng"),
    row("customers", {}, { unread: 2 }),
    row("design"),
    row("leadership", { kind: "private" }),
    row("northwind", { shared: "external" }, { unread: 1 }),
    row("maya", { kind: "dm" }),
    row("daniel", { kind: "dm" }),
    row("priya", { kind: "dm" }),
  ];

  test("places listed conversations and drops the rest into their kind", () => {
    expect(layout(sidebarGroups(sections, rows))).toEqual([
      ["Starred", ["customers", "maya"]],
      ["Launch", ["daniel", "design", "leadership"]],
      ["Partners", ["northwind"]],
      ["Channels", ["eng", "general"]],
      ["Direct messages", ["priya"]],
    ]);
  });

  test("a collapsed section keeps only unread rows", () => {
    const collapsed = sidebarGroups(sections, [
      ...rows.filter((entry) => entry.conversation.name !== "northwind"),
      row("northwind", { shared: "external" }),
    ]);
    expect(collapsed.find((group) => group.label === "Partners")).toMatchObject(
      { collapsed: true, rows: [] }
    );
    expect(byLabel(sidebarGroups(sections, rows), "Partners")).toEqual([
      "northwind",
    ]);
  });

  test("a section whose rows are all filtered out is hidden", () => {
    const imported = rows.filter(
      (entry) =>
        !["leadership", "northwind", "eng"].includes(
          entry.conversation.name ?? ""
        )
    );
    expect(layout(sidebarGroups(sections, imported))).toEqual([
      ["Starred", ["customers", "maya"]],
      ["Launch", ["daniel", "design"]],
      ["Channels", ["general"]],
      ["Direct messages", ["priya"]],
    ]);
  });

  test("an empty section with no members still shows", () => {
    expect(
      layout(
        sidebarGroups(
          [section("standard", [], { name: "Later" }), ...DEFAULT_SECTIONS],
          [row("general")]
        )
      )
    ).toEqual([
      ["Later", []],
      ["Channels", ["general"]],
      ["Direct messages", []],
    ]);
  });

  test("shared channels land in External connections and shared DMs stay in Direct messages", () => {
    const groups = sidebarGroups(DEFAULT_SECTIONS, [
      row("general"),
      row("acme", { shared: "external" }),
      row("dominik", { kind: "dm", shared: "external" }),
    ]);
    expect(layout(groups)).toEqual([
      ["Channels", ["general"]],
      ["External connections", ["acme"]],
      ["Direct messages", ["dominik"]],
    ]);
  });

  test("unshown types fall through and missing built-ins are added", () => {
    expect(
      layout(
        sidebarGroups(
          [section("unknown", ["bot"]), section("stars")],
          [row("bot", { kind: "dm" }), row("general")]
        )
      )
    ).toEqual([
      ["Channels", ["general"]],
      ["Direct messages", ["bot"]],
    ]);
  });
});

describe("sidebarGroups show filter", () => {
  const now = Date.parse("2026-11-02T12:00:00Z");
  const daysAgo = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000);
  const rows = [
    row("fresh", { latestMessageAt: daysAgo(3) }),
    row("stale", { latestMessageAt: daysAgo(90) }),
    row("noisy", { latestMessageAt: daysAgo(90) }, { unread: 4 }),
    row("hushed", { latestMessageAt: daysAgo(90) }, { unread: 4, muted: true }),
    row(
      "pinged",
      { latestMessageAt: daysAgo(90) },
      { mentions: 1, muted: true }
    ),
    row("fav", { latestMessageAt: daysAgo(90) }),
  ];
  const sections = [section("stars", ["fav"]), ...DEFAULT_SECTIONS];
  const shown = (
    show: "all" | "unreads" | "active",
    activeId?: `chcv_${string}`
  ) =>
    sidebarGroups(
      sections,
      rows,
      activeId === undefined ? null : ConversationId.make(activeId),
      {
        hideMuted: false,
        now,
        show,
        slack: null,
        sort: "alphabetical",
        title: (conversation) => conversation.name ?? "",
      }
    );

  test("all keeps every joined channel", () => {
    expect(byLabel(shown("all"), "Channels")).toEqual([
      "fresh",
      "hushed",
      "noisy",
      "pinged",
      "stale",
    ]);
  });

  test("unreads keeps unmuted unreads, mentions and stars", () => {
    expect(layout(shown("unreads"))).toEqual([
      ["Starred", ["fav"]],
      ["Channels", ["noisy", "pinged"]],
      ["Direct messages", []],
    ]);
  });

  test("keeps muted badges even in collapsed or hide-muted sections", () => {
    const badgeRows = [
      ...rows,
      row("dm", { kind: "dm" }, { muted: true, unread: 3 }),
      row("group", { kind: "group" }, { closed: true, muted: true, unread: 2 }),
      row("read-group", { kind: "group" }, { closed: true, muted: true }),
    ];
    expect(
      layout(
        sidebarGroups(
          [
            section("channels", [], { collapsed: true }),
            section("direct_messages", [], { collapsed: true }),
          ],
          badgeRows,
          null,
          {
            hideMuted: true,
            now,
            show: "unreads",
            slack: null,
            sort: "alphabetical",
            title: (conversation) => conversation.name ?? "",
          }
        )
      )
    ).toEqual([
      ["Channels", ["noisy", "pinged"]],
      ["Direct messages", ["dm", "group"]],
    ]);
  });

  test("active adds channels with a message in the last 30 days", () => {
    expect(byLabel(shown("active"), "Channels")).toEqual([
      "fresh",
      "noisy",
      "pinged",
    ]);
  });

  test("the open conversation always shows", () => {
    expect(byLabel(shown("unreads", "chcv_stale"), "Channels")).toEqual([
      "noisy",
      "pinged",
      "stale",
    ]);
  });
});

describe("sidebarGroups same as Slack", () => {
  const now = Date.parse("2026-11-02T12:00:00Z");
  const daysAgo = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000);
  const rows = [
    row("talking", { latestMessageAt: daysAgo(2) }, { activeAt: daysAgo(2) }),
    row("joins", { latestMessageAt: daysAgo(1) }, { activeAt: daysAgo(200) }),
    row("oldapi", { latestMessageAt: daysAgo(4) }),
    row(
      "unread",
      { latestMessageAt: daysAgo(90) },
      { unread: 2, activeAt: daysAgo(90) }
    ),
    row(
      "pinged",
      { latestMessageAt: daysAgo(90) },
      { unread: 1, mentions: 1, activeAt: daysAgo(90) }
    ),
    row(
      "quiet",
      { latestMessageAt: daysAgo(5) },
      { muted: true, activeAt: daysAgo(5) }
    ),
    row("fav", { latestMessageAt: daysAgo(90) }, { activeAt: daysAgo(90) }),
    row("empty", {}, { activeAt: null }),
    row(
      "maya",
      { kind: "dm", dmMemberId: ExternalId.make("U0MAYA") },
      { unread: 1, mentions: 1, activeAt: daysAgo(1) }
    ),
    row(
      "dan",
      { kind: "dm", dmMemberId: ExternalId.make("U0DAN") },
      { activeAt: daysAgo(60) }
    ),
  ];
  const sections = [section("stars", ["fav"]), ...DEFAULT_SECTIONS];
  const shown = (
    slack: SlackSidebarPrefs | null,
    activeId: `chcv_${string}` | null = null
  ) =>
    layout(
      sidebarGroups(
        sections,
        rows,
        activeId === null ? null : ConversationId.make(activeId),
        {
          hideMuted: false,
          now,
          show: "slack",
          slack,
          sort: "alphabetical",
          title: (conversation) => conversation.name ?? "",
        }
      )
    );

  test("without Slack's preference it hides what Slack's default hides", () => {
    expect(shown(null)).toEqual([
      ["Starred", ["fav"]],
      ["Channels", ["empty", "oldapi", "pinged", "quiet", "talking", "unread"]],
      ["Direct messages", ["maya"]],
    ]);
  });

  test("active only keeps unread, starred and open conversations", () => {
    expect(shown({ filter: "active", hideMuted: false }, "chcv_joins")).toEqual(
      [
        ["Starred", ["fav"]],
        [
          "Channels",
          ["empty", "joins", "oldapi", "pinged", "quiet", "talking", "unread"],
        ],
        ["Direct messages", ["maya"]],
      ]
    );
  });

  test("unread messages keeps only unread conversations", () => {
    expect(shown({ filter: "unreads", hideMuted: false })).toEqual([
      ["Starred", ["fav"]],
      ["Channels", ["pinged", "unread"]],
      ["Direct messages", ["maya"]],
    ]);
  });

  test("mentions still keeps every unread conversation", () => {
    expect(shown({ filter: "mentions", hideMuted: false })).toEqual([
      ["Starred", ["fav"]],
      ["Channels", ["pinged", "unread"]],
      ["Direct messages", ["maya"]],
    ]);
  });

  test("all shows everything, minus muted channels when Slack hides them", () => {
    expect(shown({ filter: "all", hideMuted: true })).toEqual([
      ["Starred", ["fav"]],
      ["Channels", ["empty", "joins", "oldapi", "pinged", "talking", "unread"]],
      ["Direct messages", ["dan", "maya"]],
    ]);
  });
});

describe("sidebarGroups with Slack section settings", () => {
  const at = (iso: string) => new Date(iso);
  const rows = [
    row("alpha", { latestMessageAt: at("2026-10-01T09:00:00Z") }),
    row("beta", { latestMessageAt: at("2026-10-03T09:00:00Z") }, { unread: 2 }),
    row(
      "gamma",
      { latestMessageAt: at("2026-10-02T09:00:00Z") },
      { unread: 1, mentions: 1 }
    ),
    row("delta", { latestMessageAt: at("2026-10-04T09:00:00Z") }),
    row("eps", { latestMessageAt: at("2026-10-05T09:00:00Z") }),
  ];
  const grouped = (
    sections: readonly SidebarSection[],
    slack: SlackSidebarPrefs = { filter: "all", hideMuted: false },
    sort: "slack" | "alphabetical" = "slack"
  ) =>
    layout(
      sidebarGroups(sections, rows, null, {
        hideMuted: false,
        now: at("2026-10-06T09:00:00Z").getTime(),
        show: "slack",
        slack,
        sort,
        title: (conversation) => conversation.name ?? "",
      })
    );

  test("each section uses its own Slack sort with mentions on top", () => {
    expect(
      grouped([
        section("standard", ["alpha", "beta", "gamma"], {
          name: "Recent",
          sort: "recent",
        }),
        section("channels", [], { sort: "alphabetical" }),
      ])
    ).toEqual([
      ["Recent", ["gamma", "beta", "alpha"]],
      ["Channels", ["delta", "eps"]],
      ["Direct messages", []],
    ]);
  });

  test("priority puts mentions, then unreads, then recent activity", () => {
    expect(
      grouped([section("channels", [], { sort: "priority" })], {
        filter: "all",
        hideMuted: false,
        boostMentions: false,
      })[0]
    ).toEqual(["Channels", ["gamma", "beta", "eps", "delta", "alpha"]]);
  });

  test("Slack's mention boost can be off", () => {
    expect(
      grouped([section("channels")], {
        filter: "all",
        hideMuted: false,
        boostMentions: false,
      })[0]
    ).toEqual(["Channels", ["alpha", "beta", "delta", "eps", "gamma"]]);
  });

  test("a section's own filter overrides Slack's global one", () => {
    expect(
      grouped([
        section("standard", ["alpha", "beta"], {
          name: "Everything",
          filter: "all",
        }),
        section("channels", [], { filter: "unreads" }),
      ])
    ).toEqual([
      ["Everything", ["alpha", "beta"]],
      ["Channels", ["gamma"]],
      ["Direct messages", []],
    ]);
  });

  test("a chosen Avazal sort ignores Slack's per-section sort", () => {
    expect(
      grouped(
        [section("channels", [], { sort: "recent" })],
        { filter: "all", hideMuted: false },
        "alphabetical"
      )[0]
    ).toEqual(["Channels", ["alpha", "beta", "delta", "eps", "gamma"]]);
  });
});

describe("sidebarGroups with Slack's Apps section", () => {
  const rows = [
    row("maya", { kind: "dm" }),
    row("helper", { kind: "dm" }),
    row("general"),
  ];
  const isApp = (conversation: Conversation) => conversation.name === "helper";

  test("app DMs land in Apps when Slack has that section", () => {
    expect(
      layout(
        sidebarGroups(
          [
            section("channels"),
            section("direct_messages"),
            section("recent_apps"),
          ],
          rows,
          null,
          {
            hideMuted: false,
            isApp,
            now: 0,
            show: "all",
            slack: null,
            sort: "alphabetical",
            title: (conversation) => conversation.name ?? "",
          }
        )
      )
    ).toEqual([
      ["Channels", ["general"]],
      ["Direct messages", ["maya"]],
      ["Apps", ["helper"]],
    ]);
  });

  test("without an Apps section app DMs stay in Direct messages", () => {
    expect(
      byLabel(
        sidebarGroups(DEFAULT_SECTIONS, rows, null, {
          hideMuted: false,
          isApp,
          now: 0,
          show: "all",
          slack: null,
          sort: "alphabetical",
          title: (conversation) => conversation.name ?? "",
        }),
        "Direct messages"
      )
    ).toEqual(["helper", "maya"]);
  });
});

describe("newestUnreadId", () => {
  const at = (iso: string) => ({ latestMessageAt: new Date(iso) });
  const rows = [
    row("old", at("2026-11-18T09:00:00Z"), { unread: 2 }),
    row("new", at("2026-11-18T10:00:00Z"), { unread: 1 }),
    row("muted", at("2026-11-18T11:00:00Z"), { unread: 4, muted: true }),
    row("read", at("2026-11-18T12:00:00Z")),
  ];

  test("picks the unread conversation with the latest message", () => {
    expect(newestUnreadId(rows, new Set())).toBe(
      ConversationId.make("chcv_new")
    );
  });

  test("skips conversations already on screen", () => {
    expect(newestUnreadId(rows, new Set(["chcv_new"]))).toBe(
      ConversationId.make("chcv_old")
    );
  });

  test("is null when nothing is unread", () => {
    expect(newestUnreadId(rows.slice(2), new Set())).toBeNull();
  });
});
