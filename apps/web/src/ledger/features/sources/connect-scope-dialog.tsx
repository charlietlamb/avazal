import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

const START = "Start recording";

export function ConnectScopeDialog() {
  const { search, update } = useSourcesSearch();
  if (search.slack === "connected" && search.source) {
    return (
      <SlackScopeDialog
        confirmLabel={START}
        onOpenChange={(open) =>
          open || update({ slack: undefined, source: undefined }, true)
        }
        open
        sourceId={search.source}
      />
    );
  }
  if (search.github === "connected" && search.installation) {
    return (
      <GitHubScopeDialog
        confirmLabel={START}
        installationId={String(search.installation)}
        onOpenChange={(open) =>
          open || update({ github: undefined, installation: undefined }, true)
        }
        open
      />
    );
  }
  return null;
}
