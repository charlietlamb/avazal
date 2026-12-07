import { IconButton } from "@/ledger/components/controls/icon-button";
import {
  chevronDownGlyph,
  chevronUpGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import type { PanelPosition } from "@/ledger/components/panel/panel-position";

export function PanelStepper({
  position,
}: {
  readonly position: PanelPosition;
}) {
  return (
    <>
      <span className="mr-1 shrink-0 font-medium text-ink-muted text-xs/4 tabular-nums">
        {position.index + 1} / {position.total}
      </span>
      <IconButton
        aria-label="Previous"
        className="text-icon hover:text-ink"
        disabled={position.previous === undefined}
        glyph={chevronUpGlyph}
        onClick={position.previous}
        size={15}
      />
      <IconButton
        aria-label="Next"
        className="text-icon hover:text-ink"
        disabled={position.next === undefined}
        glyph={chevronDownGlyph}
        onClick={position.next}
        size={15}
      />
      <span className="mx-0.5 h-3.5 w-px shrink-0 bg-line-strong" />
    </>
  );
}
