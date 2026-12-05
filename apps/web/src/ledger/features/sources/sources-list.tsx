import { useSuspenseQuery } from "@tanstack/react-query";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import type { SourceActions } from "@/ledger/features/sources/source-connection-actions";
import { SourceRow } from "@/ledger/features/sources/source-row";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export function SourcesList(actions: SourceActions) {
  const { data } = useSuspenseQuery(sourcesOptions());
  const { search } = useSourcesSearch();
  return (
    <div className="flex flex-col">
      {filterSources(data.items, search).map((source) => (
        <SourceRow actions={actions} key={source.id} source={source} />
      ))}
    </div>
  );
}
