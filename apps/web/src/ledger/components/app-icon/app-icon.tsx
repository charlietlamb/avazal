import {
  claudeGlyph,
  cursorGlyph,
} from "@/ledger/components/icon/glyphs/app-glyphs";
import { apiKeyGlyph } from "@/ledger/components/icon/glyphs/settings-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const APP_ICONS = [
  { name: /claude/i, glyph: claudeGlyph, size: 15 },
  { name: /cursor/i, glyph: cursorGlyph, size: 14 },
] as const;

const FALLBACK = { glyph: apiKeyGlyph, size: 14 };

export function AppIcon({ name }: { readonly name: string }) {
  const { glyph, size } =
    APP_ICONS.find((icon) => icon.name.test(name)) ?? FALLBACK;
  return <Icon glyph={glyph} size={size} />;
}
