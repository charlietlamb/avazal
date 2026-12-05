import type { SourceKind } from "@/ledger/api/contract/source";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  vercelGlyph,
  webhookGlyph,
} from "@/ledger/components/icon/glyphs/source-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

const MENU_GLYPH: Partial<
  Record<SourceKind, { readonly glyph: Glyph; readonly strokeWidth?: number }>
> = {
  vercel: { glyph: { ...vercelGlyph, viewBox: "-1 -1 26 26" } },
  webhook: { glyph: webhookGlyph, strokeWidth: 1.6 },
};

export function MenuSourceIcon({ kind }: { readonly kind: SourceKind }) {
  const menuGlyph = MENU_GLYPH[kind];
  if (menuGlyph) {
    return (
      <Icon
        className="text-icon"
        glyph={menuGlyph.glyph}
        size={12}
        strokeWidth={menuGlyph.strokeWidth}
      />
    );
  }
  return <SourceIcon className="rounded-[3px]" kind={kind} size={12} />;
}
