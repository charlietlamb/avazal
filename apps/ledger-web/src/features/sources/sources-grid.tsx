import { useSuspenseQuery } from "@tanstack/react-query";
import { AvailableCard } from "@/features/sources/available-card";
import { filterSources } from "@/features/sources/filter-sources";
import { GridSection } from "@/features/sources/grid-section";
import { SourceCard } from "@/features/sources/source-card";
import { useSourcesSearch } from "@/features/sources/use-sources-search";
import { sourceCatalogOptions, sourcesOptions } from "@/queries/source-queries";

export function SourcesGrid() {
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const { data: catalog } = useSuspenseQuery(sourceCatalogOptions());
  const { search } = useSourcesSearch();
  return (
    <>
      <GridSection title="Connected">
        {filterSources(sources.items, search).map((source) => (
          <SourceCard key={source.id} source={source} />
        ))}
      </GridSection>
      <GridSection className="mt-7" title="Available">
        {catalog.items
          .filter((source) => source.kind !== "webhook")
          .map((source) => (
            <AvailableCard key={source.id} source={source} />
          ))}
      </GridSection>
    </>
  );
}
