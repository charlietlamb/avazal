import { useSuspenseQuery } from "@tanstack/react-query";
import type { Source, SourceKind } from "@/ledger/api/contract/source";
import { MenuSourceIcon } from "@/ledger/components/source-icon/menu-source-icon";
import { MultiFilterChip } from "@/ledger/components/toolbar/multi-filter-chip";
import { useLogSearch } from "@/ledger/features/log/use-log-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const toOptions = (data: { readonly items: readonly Source[] }) =>
  data.items.map((source) => ({
    value: source.kind,
    label: source.name,
    icon: <MenuSourceIcon kind={source.kind} />,
  }));

export function LogSourceFilter() {
  const { search, update } = useLogSearch();
  const { data: options } = useSuspenseQuery({
    ...sourcesOptions(),
    select: toOptions,
  });
  return (
    <MultiFilterChip
      emptyLabel="All"
      label="Source"
      onCommit={(values) =>
        update({
          sources: values.length ? (values as SourceKind[]) : undefined,
        })
      }
      options={options}
      searchLabel="Filter sources"
      values={search.sources ?? []}
    />
  );
}
