import { Link } from "@tanstack/react-router";
import {
  chevronRightGlyph,
  moreGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";

export function SourceDetailHeader({ name }: { readonly name: string }) {
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/sources">
        Sources
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title>{name}</Panel.Title>
      <button
        aria-label="More"
        className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4"
        type="button"
      >
        <Icon glyph={moreGlyph} />
      </button>
    </Panel.Header>
  );
}
