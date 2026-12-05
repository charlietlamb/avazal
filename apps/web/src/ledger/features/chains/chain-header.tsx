import { Link } from "@tanstack/react-router";
import { IconButton } from "@/ledger/components/controls/icon-button";
import {
  chevronRightGlyph,
  moreGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";

export function ChainHeader({ chainKey }: { readonly chainKey: string }) {
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/chains">
        Chains
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title>{chainKey}</Panel.Title>
      <div className="grow basis-0" />
      <IconButton
        aria-label="Copy link"
        glyph={chainsGlyph}
        onClick={() => navigator.clipboard.writeText(window.location.href)}
      />
      <IconButton aria-label="More" glyph={moreGlyph} />
    </Panel.Header>
  );
}
