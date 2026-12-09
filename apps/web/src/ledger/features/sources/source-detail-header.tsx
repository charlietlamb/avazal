import { useNavigate } from "@tanstack/react-router";
import { isConnection, type Source } from "@/ledger/api/contract/source";
import { Panel } from "@/ledger/components/panel/panel";
import { ConnectionActions } from "@/ledger/features/sources/connection-actions";
import { SourceMenu } from "@/ledger/features/sources/source-menu";

export function SourceDetailHeader({ source }: { readonly source: Source }) {
  const navigate = useNavigate();
  return (
    <Panel.Header title={source.name}>
      <Panel.DetailActions>
        {isConnection(source) ? (
          <ConnectionActions source={source} />
        ) : (
          <SourceMenu
            onRemoved={() => navigate({ to: "/sources" })}
            source={source}
          />
        )}
      </Panel.DetailActions>
    </Panel.Header>
  );
}
