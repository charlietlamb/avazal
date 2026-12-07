import { heldScopes } from "@avazal/ledger/api/caller";
import {
  LEDGER_SCOPE_LABELS,
  type LedgerScope,
} from "@avazal/ledger/schema/oauth-scopes";
import type { Role } from "@avazal/ledger/schema/settings";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  chainsGlyph,
  logGlyph,
  peopleGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import {
  eventsAccessGlyph,
  triggersAccessGlyph,
} from "@/ledger/components/icon/glyphs/settings-glyphs";

export type KeyScope = Exclude<LedgerScope, "offline_access">;

const SCOPE_GLYPHS: Readonly<Record<KeyScope, Glyph>> = {
  "ledger:read": logGlyph,
  "ledger:write": eventsAccessGlyph,
  "links:decide": chainsGlyph,
  "triggers:write": triggersAccessGlyph,
  "people:link": peopleGlyph,
};

const KEY_SCOPES = Object.keys(SCOPE_GLYPHS) as readonly KeyScope[];

export const scopeRows = (role: Role) => {
  const held = heldScopes(role);
  return KEY_SCOPES.filter((scope) => held.includes(scope)).map((scope) => ({
    scope,
    glyph: SCOPE_GLYPHS[scope],
    label: LEDGER_SCOPE_LABELS[scope],
  }));
};

export const chosenScopes = (chosen: Readonly<Record<KeyScope, boolean>>) =>
  KEY_SCOPES.filter((scope) => chosen[scope]);

export const DEFAULT_SCOPES: Record<KeyScope, boolean> = {
  "ledger:read": true,
  "ledger:write": false,
  "links:decide": false,
  "triggers:write": false,
  "people:link": false,
};

export const EXPIRY_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "never", label: "Never" },
] as const;
