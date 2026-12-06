import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";

export function InboxUnavailable() {
  return <PaneEmpty glyph={inboxGlyph} title="This item isn’t available" />;
}
