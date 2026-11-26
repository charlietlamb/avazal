import { describe, expect, test } from "bun:test";
import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuGroup,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";

const NOOP = () => undefined;

const item = (label: string, hint: string | null = null): CommandMenuItem => ({
  key: label,
  label,
  hint,
  icon: null,
  keywords: [label],
  onSelect: NOOP,
});

const GROUPS: readonly CommandMenuGroup[] = [
  {
    heading: "Actions",
    items: [item("New message"), item("Toggle theme")],
  },
  { heading: "Go to", items: [item("Activity"), item("Design system")] },
  {
    heading: "Conversations",
    kind: "places",
    shown: "searching",
    items: [
      item("general"),
      item("team-design"),
      { ...item("design", "Channel"), unread: true },
    ],
  },
  {
    heading: "Recent",
    kind: "places",
    shown: "browsing",
    items: [item("design", "Channel"), item("Re: MSA redlines", "Mail")],
  },
];

const shape = (
  contents: CommandMenuContents,
  query: string,
  app: CommandMenuApp = "all"
) => {
  const view = commandMenuView(contents, query, app);
  return {
    searchText: view.searchText,
    sections: view.sections.map((section) => [
      section.heading,
      section.items.map((entry) => entry.label),
    ]),
  };
};

const WITH_SEARCH: CommandMenuContents = { groups: GROUPS, search: NOOP };

describe("commandMenuView", () => {
  test("shows Recent, Go to and Actions in that order with nothing typed", () => {
    expect(shape(WITH_SEARCH, " ")).toEqual({
      searchText: null,
      sections: [
        ["Recent", ["design", "Re: MSA redlines"]],
        ["Go to", ["Activity", "Design system"]],
        ["Actions", ["New message", "Toggle theme"]],
      ],
    });
  });

  test("fills recent places with the live row so unread shows", () => {
    const recent = commandMenuView(WITH_SEARCH, "").sections[0]?.items[0];
    expect(recent?.unread).toBe(true);
  });

  test("ranks typed matches by prefix and labels groups when both kinds match", () => {
    expect(shape(WITH_SEARCH, "des")).toEqual({
      searchText: "des",
      sections: [
        ["Conversations", ["design", "team-design"]],
        ["Actions", ["Design system"]],
      ],
    });
  });

  test("puts channels and people before an app's DM unless the app is named exactly", () => {
    const places: CommandMenuContents = {
      groups: [
        {
          heading: "Conversations",
          kind: "places",
          items: [
            { ...item("mintlify", "Direct message"), demoted: true },
            item("autumn-mintlify", "Channel"),
            item("Mint Park", "Direct message"),
          ],
        },
      ],
      search: NOOP,
    };
    expect([
      shape(places, "mint").sections,
      shape(places, "mintlify").sections,
    ]).toEqual([
      [[null, ["Mint Park", "autumn-mintlify", "mintlify"]]],
      [[null, ["mintlify", "autumn-mintlify"]]],
    ]);
  });

  test("drops the group labels when only one kind matches", () => {
    expect(shape(WITH_SEARCH, "gen").sections).toEqual([[null, ["general"]]]);
  });

  test("offers only the message search when nothing matches", () => {
    expect([
      shape(WITH_SEARCH, "refund approvals q3"),
      shape({ groups: GROUPS, search: null }, "refund"),
    ]).toEqual([
      { searchText: "refund approvals q3", sections: [] },
      { searchText: null, sections: [] },
    ]);
  });

  test("shows only one app's items, conversations included, without repeats", () => {
    const chat = (entry: CommandMenuItem): CommandMenuItem => ({
      ...entry,
      app: "chat",
    });
    const groups = GROUPS.map((group) =>
      group.heading === "Actions"
        ? group
        : {
            ...group,
            items: group.items.map((entry) =>
              entry.label === "Re: MSA redlines"
                ? { ...entry, app: "mail" as const }
                : chat(entry)
            ),
          }
    );
    expect(shape({ groups, search: null }, "", "chat").sections).toEqual([
      ["Recent", ["design"]],
      ["Go to", ["Activity", "Design system"]],
      ["Conversations", ["general", "team-design"]],
    ]);
  });

  test("leads with an app's commands when the query names that app", () => {
    const groups: readonly CommandMenuGroup[] = [
      {
        heading: "Go to",
        items: [
          { ...item("Go to Email"), app: "mail" },
          { ...item("Go to Slack"), app: "chat" },
        ],
      },
      {
        heading: "Slack",
        shown: "searching",
        items: [
          { ...item("Activity"), app: "chat" },
          { ...item("Threads"), app: "chat" },
        ],
      },
      {
        heading: "Conversations",
        kind: "places",
        shown: "searching",
        items: [{ ...item("slack-help", "Channel"), app: "chat" }],
      },
    ];
    expect([
      shape({ groups, search: null }, "sla").sections,
      shape({ groups, search: null }, "sl").sections,
    ]).toEqual([
      [
        ["Slack", ["Go to Slack", "Activity", "Threads"]],
        ["Conversations", ["slack-help"]],
      ],
      [
        ["Conversations", ["slack-help"]],
        ["Actions", ["Go to Slack"]],
      ],
    ]);
  });

  test("searches inside the chosen app only", () => {
    expect([
      shape({ ...WITH_SEARCH, searchApp: "chat" }, "des", "mail"),
      shape({ ...WITH_SEARCH, searchApp: "chat" }, "zzz", "chat").searchText,
    ]).toEqual([{ searchText: null, sections: [] }, "zzz"]);
  });
});
