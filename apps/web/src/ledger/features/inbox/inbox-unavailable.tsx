import type { ErrorComponentProps } from "@tanstack/react-router";
import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneError } from "@/ledger/components/pane-empty/pane-error";

export function InboxUnavailable({ error, reset }: ErrorComponentProps) {
  return (
    <PaneError error={error} glyph={inboxGlyph} noun="item" reset={reset} />
  );
}
