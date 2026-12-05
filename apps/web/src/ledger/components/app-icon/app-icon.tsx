import type { ConnectedApp } from "@/ledger/api/contract/access";
import {
  claudeGlyph,
  cursorGlyph,
} from "@/ledger/components/icon/glyphs/app-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const APP_ICON = {
  claude: { glyph: claudeGlyph, size: 15 },
  cursor: { glyph: cursorGlyph, size: 14 },
} as const;

export function AppIcon({ kind }: { readonly kind: ConnectedApp["kind"] }) {
  const { glyph, size } = APP_ICON[kind];
  return <Icon glyph={glyph} size={size} />;
}
