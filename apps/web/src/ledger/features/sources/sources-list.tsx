import { useSuspenseQuery } from "@tanstack/react-query";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import { SourceRow } from "@/ledger/features/sources/source-row";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export function SourcesList() {
  const { data } = useSuspenseQuery(sourcesOptions());
  const { search } = useSourcesSearch();
  return (
    <div className="flex flex-col">
      {filterSources(data.items, search).map((source) => (
        <SourceRow key={source.id} source={source} />
      ))}
    </div>
  );
}
