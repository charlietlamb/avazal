import { Link, useNavigate } from "@tanstack/react-router";
import { isConnection, type Source } from "@/ledger/api/contract/source";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { ConnectionActions } from "@/ledger/features/sources/connection-actions";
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
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {isConnection(source) ? (
          <ConnectionActions source={source} />
        ) : (
          <SourceMenu
            onRemoved={() => navigate({ to: "/sources" })}
            source={source}
          />
        )}
      </div>
    </Panel.Header>
  );
}
