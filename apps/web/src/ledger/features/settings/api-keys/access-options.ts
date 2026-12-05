import type { AccessArea, AccessLevel } from "@/ledger/api/contract/access";
import type { SegmentedOption } from "@/ledger/components/controls/segmented";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  generalGlyph,
  peopleGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import {
  eventsAccessGlyph,
  triggersAccessGlyph,
} from "@/ledger/components/icon/glyphs/settings-glyphs";

export const ACCESS_ROWS: readonly {
  readonly area: AccessArea;
  readonly glyph: Glyph;
  readonly label: string;
}[] = [
  { area: "events", label: "Events", glyph: eventsAccessGlyph },
  { area: "people", label: "People", glyph: peopleGlyph },
  { area: "triggers", label: "Triggers", glyph: triggersAccessGlyph },
  { area: "settings", label: "Settings", glyph: generalGlyph },
];

export const ACCESS_LEVEL_OPTIONS: readonly SegmentedOption<AccessLevel>[] = [
  { value: "none", label: "None" },
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
];

export const EXPIRY_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "never", label: "Never" },
] as const;

export const DEFAULT_ACCESS = {
  events: "read",
  people: "read",
  triggers: "none",
  settings: "none",
} as const satisfies Record<AccessArea, AccessLevel>;
