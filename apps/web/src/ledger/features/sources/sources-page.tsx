import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { AddSourceDialog } from "@/ledger/features/sources/add-source-dialog";
import { GitHubAppSection } from "@/ledger/features/sources/github-app-section";
import { GitHubCallbackNotice } from "@/ledger/features/sources/github-callback-notice";
import { githubSetupMessage } from "@/ledger/features/sources/github-setup-message";
import { SourcesGrid } from "@/ledger/features/sources/sources-grid";
import { SourcesList } from "@/ledger/features/sources/sources-list";
import { SourcesToolbar } from "@/ledger/features/sources/sources-toolbar";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function SourcesPage() {
  const { search } = useSourcesSearch();
  const github = useGitHubSetup();

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sources</Panel.Title>
      </Panel.Header>
      <SourcesToolbar />
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-3 pt-3 sm:px-6">
        <GitHubCallbackNotice />
        {showsSampleData ? null : (
          <GitHubAppSection
            canReverify={github.block === undefined}
            connections={github.connections}
            manager={github.manager}
            message={githubSetupMessage(github)}
            retry={github.block === "failed" ? github.retry : undefined}
          />
        )}
        {search.view === "grid" ? <SourcesGrid /> : <SourcesList />}
      </div>
      <AddSourceDialog />
    </Panel>
  );
}
