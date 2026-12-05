import { LinearScopeDialog } from "@/ledger/features/sources/linear-scope-dialog";
import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function ConnectScopeDialog() {
  const { search, update } = useSourcesSearch();
  if (search.source !== undefined) {
    return (
      <SlackScopeDialog
        confirmLabel="Start recording"
        onOpenChange={(open) => open || update({ source: undefined }, true)}
        open
        sourceId={search.source}
      />
    );
  }
  if (search.organization !== undefined) {
    return (
      <LinearScopeDialog
        confirmLabel="Start recording"
        onOpenChange={(open) =>
          open || update({ organization: undefined }, true)
        }
        open
        organizationId={search.organization}
      />
    );
  }
  return null;
}
