import { Panel } from "@/components/panel/panel";
import { AddSourceDialog } from "@/features/sources/add-source-dialog";
import { SourcesGrid } from "@/features/sources/sources-grid";
import { SourcesList } from "@/features/sources/sources-list";
import { SourcesToolbar } from "@/features/sources/sources-toolbar";
import { useSourcesSearch } from "@/features/sources/use-sources-search";

export function SourcesPage() {
  const { search } = useSourcesSearch();
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sources</Panel.Title>
      </Panel.Header>
      <SourcesToolbar />
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-6 pt-3">
        {search.view === "grid" ? <SourcesGrid /> : <SourcesList />}
      </div>
      <AddSourceDialog />
    </Panel>
  );
}
