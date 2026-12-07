import {
  gmailGlyph,
  jiraGlyph,
  notionGlyph,
} from "@/ledger/components/icon/glyphs/source-glyphs";

export const PROVIDERS = ["slack", "github", "linear"] as const;

export type Provider = (typeof PROVIDERS)[number];

export const SOON = [
  { name: "Notion", glyph: notionGlyph },
  { name: "Gmail", glyph: gmailGlyph },
  { name: "Jira", glyph: jiraGlyph },
] as const;
