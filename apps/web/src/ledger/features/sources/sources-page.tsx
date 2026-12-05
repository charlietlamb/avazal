import { plural } from "@avazal/ui/lib/text/plural";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { isActiveInstallation } from "@/ledger/api/contract/github";
import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { AddSourceDialog } from "@/ledger/features/sources/add-source-dialog";
import { GitHubAppSection } from "@/ledger/features/sources/github-app-section";
import { GitHubCallbackNotice } from "@/ledger/features/sources/github-callback-notice";
import { GitHubConnectButton } from "@/ledger/features/sources/github-connect-button";
import { SourcesGrid } from "@/ledger/features/sources/sources-grid";
import { SourcesList } from "@/ledger/features/sources/sources-list";
import { SourcesToolbar } from "@/ledger/features/sources/sources-toolbar";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export function SourcesPage() {
  const { search } = useSourcesSearch();
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const { data: session } = useSuspenseQuery(sessionOptions());
  const github = useQuery(githubStatusOptions());
  const manager = session.role !== "member";
  const connections = github.data?.connections ?? [];
  const activeInstallation = connections.some(isActiveInstallation);
  const manualBlocked = github.data === undefined || activeInstallation;
  const enabledWebhook = sources.items.some(
    (source) => source.kind === "github" && source.enabled
  );
  const connect = manager && github.data?.configured;
  let githubMessage = "No GitHub installations";
  if (github.isPending) {
    githubMessage = "Checking GitHub App status…";
  } else if (github.isError) {
    githubMessage = "Couldn’t check GitHub App status.";
  } else if (!github.data?.configured) {
    githubMessage = "GitHub App setup isn’t available.";
  } else if (enabledWebhook) {
    githubMessage =
      "Disable enabled manual GitHub webhooks before connecting the app.";
  } else if (connections.length > 0) {
    githubMessage = activeInstallation
      ? plural(connections.length, "installation")
      : "No active GitHub installations";
  } else if (!manager) {
    githubMessage = "A workspace admin can connect GitHub.";
  }
  const actions = {
    canDisableGitHub: manager && !showsSampleData,
    manualBlocked,
  };

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Sources</Panel.Title>
      </Panel.Header>
      <SourcesToolbar>
        {connect ? (
          <GitHubConnectButton blocked={enabledWebhook || github.isError} />
        ) : null}
      </SourcesToolbar>
      <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-3 pt-3 sm:px-6">
        <GitHubCallbackNotice />
        {showsSampleData ? null : (
          <GitHubAppSection
            canReverify={
              github.data?.configured === true &&
              !enabledWebhook &&
              !github.isError
            }
            connections={connections}
            manager={manager}
            message={githubMessage}
            retry={github.isError ? () => github.refetch() : undefined}
          />
        )}
        {search.view === "grid" ? (
          <SourcesGrid {...actions} />
        ) : (
          <SourcesList {...actions} />
        )}
      </div>
      <AddSourceDialog />
    </Panel>
  );
}
