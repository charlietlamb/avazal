import { useSuspenseQuery } from "@tanstack/react-query";
import { AvailableCard } from "@/ledger/features/sources/available-card";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import { GridSection } from "@/ledger/features/sources/grid-section";
import { SourceCard } from "@/ledger/features/sources/source-card";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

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
