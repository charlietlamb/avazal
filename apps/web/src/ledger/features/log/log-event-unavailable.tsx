import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { logGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";
import { useOpenEvent } from "@/ledger/features/log/use-log-search";

export function LogEventUnavailable() {
  const open = useOpenEvent();
  return (
    <aside aria-label="Event" className="flex h-full w-full flex-col bg-panel">
      <header className="flex h-13 shrink-0 items-center justify-end pr-3 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]">
        <IconButton
          aria-label="Close"
          glyph={closeGlyph}
          onClick={() => open(undefined)}
          size={14}
        />
      </header>
      <PaneEmpty glyph={logGlyph} title="This event isn’t available" />
    </aside>
  );
}
