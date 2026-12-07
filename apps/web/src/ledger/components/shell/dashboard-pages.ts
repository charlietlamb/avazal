import {
  chainsGlyph,
  dataGlyph,
  directoryGlyph,
  generalGlyph,
  inboxGlyph,
  keyGlyph,
  logGlyph,
  peopleGlyph,
  profileGlyph,
  sessionsGlyph,
  sourcesGlyph,
  triggersGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";

export const BOARDS = [
  { glyph: inboxGlyph, label: "Inbox", to: "/inbox" },
  { glyph: logGlyph, label: "Log", to: "/" },
  { glyph: chainsGlyph, label: "Chains", to: "/chains" },
  { glyph: peopleGlyph, label: "People", to: "/people" },
  { glyph: triggersGlyph, label: "Triggers", to: "/triggers" },
  { glyph: sourcesGlyph, label: "Sources", to: "/sources" },
] as const;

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
