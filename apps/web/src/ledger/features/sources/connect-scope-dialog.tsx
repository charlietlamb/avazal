import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function ConnectScopeDialog() {
  const { search, update } = useSourcesSearch();
  return search.source === undefined ? null : (
    <SlackScopeDialog
      confirmLabel="Start recording"
      onOpenChange={(open) => open || update({ source: undefined }, true)}
      open
      sourceId={search.source}
    />
  );
}
