import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { AddSourceDialog } from "@/ledger/features/sources/add-source-dialog";
import { GitHubAppSection } from "@/ledger/features/sources/github-app-section";
import { GitHubCallbackNotice } from "@/ledger/features/sources/github-callback-notice";
import { GitHubSetup } from "@/ledger/features/sources/github-setup";
import { useGitHubSetupContext } from "@/ledger/features/sources/github-setup-context";
import { githubSetupMessage } from "@/ledger/features/sources/github-setup-message";
import { SourcesGrid } from "@/ledger/features/sources/sources-grid";
import { SourcesList } from "@/ledger/features/sources/sources-list";
import { SourcesToolbar } from "@/ledger/features/sources/sources-toolbar";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function SourcesPage() {
  return (
    <GitHubSetup.Provider>
      <SourcesView />
    </GitHubSetup.Provider>
  );
}

function SourcesView() {
  const { search } = useSourcesSearch();
  const setup = useGitHubSetupContext();
  const { state, actions, meta } = setup;

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sources</Panel.Title>
      </Panel.Header>
      <SourcesToolbar>
        {state.block ? null : <GitHubSetup.ConnectButton />}
      </SourcesToolbar>
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-3 pt-3 sm:px-6">
        <GitHubCallbackNotice />
        {showsSampleData ? null : (
          <GitHubAppSection
            canReverify={
              state.block === undefined && state.manualWebhooks === 0
            }
            connections={meta.connections}
            manager={state.manager}
            message={githubSetupMessage(setup)}
            retry={state.block === "failed" ? actions.retryStatus : undefined}
          />
        )}
        {search.view === "grid" ? <SourcesGrid /> : <SourcesList />}
      </div>
      <AddSourceDialog />
    </Panel>
  );
}
