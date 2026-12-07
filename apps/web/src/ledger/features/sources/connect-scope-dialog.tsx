import { useQuery } from "@tanstack/react-query";
import { isConnection } from "@/ledger/api/contract/source";
import { ConnectionScopeDialog } from "@/ledger/features/sources/connection-scope-dialog";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export function ConnectScopeDialog() {
  const { search, update } = useSourcesSearch();
  const sources = useQuery({
    ...sourcesOptions(),
    enabled: search.source !== undefined,
  });
  const source = sources.data?.items.find(({ id }) => id === search.source);
  if (source === undefined || !isConnection(source)) {
    return null;
  }
  return (
    <ConnectionScopeDialog
      confirmLabel="Start recording"
      onOpenChange={(open) =>
        open || update({ source: undefined, via: undefined }, true)
      }
      open
      organization={search.via === "organization"}
      source={source}
    />
  );
}
