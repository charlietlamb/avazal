import { Link, useNavigate } from "@tanstack/react-router";
import { isConnection, type Source } from "@/ledger/api/contract/source";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceMenu } from "@/ledger/features/sources/source-menu";

export function SourceDetailHeader({ source }: { readonly source: Source }) {
  const navigate = useNavigate();
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/sources">
        Sources
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title>{source.name}</Panel.Title>
      {!isConnection(source) ? (
        <div className="ml-auto shrink-0">
          <SourceMenu
            onRemoved={() => navigate({ to: "/sources" })}
            source={source}
          />
        </div>
      ) : null}
    </Panel.Header>
  );
}
