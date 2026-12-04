import { useSuspenseQuery } from "@tanstack/react-query";
import { filterSources } from "@/features/sources/filter-sources";
import { SourceRow } from "@/features/sources/source-row";
import { useSourcesSearch } from "@/features/sources/use-sources-search";
import { sourcesOptions } from "@/queries/source-queries";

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
