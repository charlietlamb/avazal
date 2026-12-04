import { useSuspenseQuery } from "@tanstack/react-query";
import type { Source, SourceKind } from "@/api/contract/source";
import { SourceIcon } from "@/components/source-icon/source-icon";
import { MultiFilterChip } from "@/components/toolbar/multi-filter-chip";
import { useLogSearch } from "@/features/log/use-log-search";
import { sourcesOptions } from "@/queries/source-queries";

const toOptions = (data: { readonly items: readonly Source[] }) =>
  data.items.map((source) => ({
    value: source.kind,
    label: source.name,
    icon: <SourceIcon className="rounded-[3px]" kind={source.kind} size={12} />,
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
