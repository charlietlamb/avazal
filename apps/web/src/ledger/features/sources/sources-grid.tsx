import { useSuspenseQuery } from "@tanstack/react-query";
import { AvailableCard } from "@/ledger/features/sources/available-card";
import { GridSection } from "@/ledger/features/sources/grid-section";
import { SourceCard } from "@/ledger/features/sources/source-card";
import { useSourceItems } from "@/ledger/features/sources/use-source-items";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function SourcesGrid() {
  const { data: sources } = useSuspenseQuery(sourcesOptions());
  const { data: catalog } = useSuspenseQuery(sourceCatalogOptions());
  const items = useSourceItems();
  const connectedKinds = new Set(sources.items.map((source) => source.kind));
  const available = catalog.items.filter(
    (source) =>
      source.kind !== "webhook" &&
      source.kind !== "github" &&
      !connectedKinds.has(source.kind)
  );
  return (
    <>
      {items.length > 0 ? (
        <GridSection title="Connected">
          {items.map((item) => (
            <SourceCard item={item} key={item.id} />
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
