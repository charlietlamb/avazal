import { Link } from "@tanstack/react-router";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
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
    </Panel.Header>
  );
}
