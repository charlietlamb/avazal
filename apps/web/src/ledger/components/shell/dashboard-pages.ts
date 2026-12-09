import {
  chainsGlyph,
  dataGlyph,
  directoryGlyph,
  generalGlyph,
  inboxGlyph,
  keyGlyph,
  logGlyph,
  organizationsGlyph,
  overviewGlyph,
  peopleGlyph,
  profileGlyph,
  sessionsGlyph,
  settingsGlyph,
  sourcesGlyph,
  triggersGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";

export const INBOX_PAGE = {
  glyph: inboxGlyph,
  label: "Inbox",
  to: "/inbox",
} as const;

export const BOARD_GROUPS = [
  {
    label: "Activity",
    pages: [
      { glyph: chainsGlyph, label: "Chains", to: "/chains" },
      { glyph: logGlyph, label: "Log", to: "/" },
    ],
  },
  {
    label: "Workspace",
    pages: [{ glyph: peopleGlyph, label: "People", to: "/people" }],
  },
  {
    label: "Automate",
    pages: [
      { glyph: triggersGlyph, label: "Triggers", to: "/triggers" },
      { glyph: sourcesGlyph, label: "Sources", to: "/sources" },
    ],
  },
] as const;

type GroupedBoard = (typeof BOARD_GROUPS)[number]["pages"][number];

export const BOARDS = [
  INBOX_PAGE,
  ...BOARD_GROUPS.flatMap<GroupedBoard>(({ pages }) => pages),
];

export const STAFF_PAGES = {
  overview: { glyph: overviewGlyph, label: "Overview", to: "/staff" },
  organizations: {
    glyph: organizationsGlyph,
    label: "Organizations",
    to: "/staff/organizations",
  },
  people: { glyph: peopleGlyph, label: "People", to: "/staff/people" },
} as const;

export const SETTINGS_PAGE = {
  glyph: settingsGlyph,
  label: "Settings",
  to: "/settings",
} as const;

export const ACCOUNT_SETTINGS = [
  { glyph: profileGlyph, label: "Profile", to: "/settings/profile" },
  { glyph: sessionsGlyph, label: "Sessions", to: "/settings/sessions" },
] as const;

export const WORKSPACE_SETTINGS = [
  { glyph: generalGlyph, label: "General", to: "/settings/general" },
  { glyph: peopleGlyph, label: "Members", to: "/settings/members" },
  { glyph: directoryGlyph, label: "People", to: "/settings/people" },
  { glyph: keyGlyph, label: "API keys", to: "/settings/api-keys" },
  { glyph: dataGlyph, label: "Data", to: "/settings/data" },
] as const;
