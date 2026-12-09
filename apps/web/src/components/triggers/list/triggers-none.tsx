import { triggersGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";

export function TriggersNone() {
  return <PaneEmpty glyph={triggersGlyph} title="No triggers yet" />;
}
