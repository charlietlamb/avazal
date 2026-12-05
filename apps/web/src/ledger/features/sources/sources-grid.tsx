import { useSuspenseQuery } from "@tanstack/react-query";
import { AvailableCard } from "@/ledger/features/sources/available-card";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import { GridSection } from "@/ledger/features/sources/grid-section";
import { SourceCard } from "@/ledger/features/sources/source-card";
import type { SourceActions } from "@/ledger/features/sources/source-connection-actions";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function SourcesGrid(actions: SourceActions) {
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const { data: catalog } = useSuspenseQuery(sourceCatalogOptions());
  const { search } = useSourcesSearch();
  const connectedKinds = new Set(sources.items.map((source) => source.kind));
  const available = catalog.items.filter(
    (source) =>
      source.kind !== "webhook" &&
      source.kind !== "github" &&
      !connectedKinds.has(source.kind)
  );
  const filtered = filterSources(sources.items, search);
  return (
    <>
      {filtered.length > 0 ? (
        <GridSection title="Connected">
          {filtered.map((source) => (
            <SourceCard actions={actions} key={source.id} source={source} />
          ))}
        </GridSection>
      ) : null}
      {available.length > 0 ? (
        <GridSection className="mt-7" title="Available">
          {available.map((source) => (
            <AvailableCard key={source.id} source={source} />
          ))}
        </GridSection>
      ) : null}
    </>
  );
}
