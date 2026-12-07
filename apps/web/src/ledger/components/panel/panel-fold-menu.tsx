import { IconButton } from "@/ledger/components/controls/icon-button";
import {
  chevronDownGlyph,
  chevronUpGlyph,
  moreGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import type { PanelPosition } from "@/ledger/components/panel/panel-position";

export function PanelFoldMenu({
  onCopyLink,
  position,
}: {
  readonly onCopyLink: () => void;
  readonly position: PanelPosition | null;
}) {
  return (
    <Menu>
      <Menu.Trigger
        render={
          <IconButton
            aria-label="More"
            className="text-icon hover:text-ink"
            glyph={moreGlyph}
            size={15}
          />
        }
      />
      <Menu.Popup>
        {position ? (
          <>
            <Menu.Item
              disabled={position.previous === undefined}
              onClick={position.previous}
            >
              <Icon className="text-icon" glyph={chevronUpGlyph} size={14} />
              Previous
              <span className="ml-auto text-ink-subtle text-xs tabular-nums">
                {position.index + 1} / {position.total}
              </span>
            </Menu.Item>
            <Menu.Item
              disabled={position.next === undefined}
              onClick={position.next}
            >
              <Icon className="text-icon" glyph={chevronDownGlyph} size={14} />
              Next
            </Menu.Item>
          </>
        ) : null}
        <Menu.Item onClick={onCopyLink}>
          <Icon className="text-icon" glyph={chainsGlyph} size={14} />
          Copy link
        </Menu.Item>
      </Menu.Popup>
    </Menu>
  );
}
