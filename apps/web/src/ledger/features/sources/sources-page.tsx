import { Panel } from "@/ledger/components/panel/panel";
import { ConnectScopeDialog } from "@/ledger/features/sources/connect-scope-dialog";
import { SourcesGrid } from "@/ledger/features/sources/sources-grid";
import { SourcesList } from "@/ledger/features/sources/sources-list";
import { SourcesToolbar } from "@/ledger/features/sources/sources-toolbar";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function SourcesPage() {
  const { search } = useSourcesSearch();
  return (
    <Panel>
      <Panel.Header />
      <SourcesToolbar />
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-(--panel-inset) pt-3">
        {search.view === "grid" ? <SourcesGrid /> : <SourcesList />}
      </div>
      <ConnectScopeDialog />
    </Panel>
  );
}
