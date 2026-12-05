import { useQuery } from "@tanstack/react-query";
import type { LogFilters } from "@/ledger/api/contract/log";
import type { Person } from "@/ledger/api/contract/person";
import type { Source, SourceKind } from "@/ledger/api/contract/source";
import { showsSampleData } from "@/ledger/api/ledger";
import {
  peopleGlyph,
  sourcesGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { MenuSourceIcon } from "@/ledger/components/source-icon/menu-source-icon";
import type { ToolbarFilter } from "@/ledger/components/toolbar/toolbar-filter";
import { useLogSearch } from "@/ledger/features/log/use-log-search";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const SERVED_KINDS: NonNullable<LogFilters["sourceKind"]> = [
  "webhook",
  "github",
  "slack",
];

const toSourceOption = (kind: SourceKind, label: string) => ({
  value: kind,
  label,
  icon: <MenuSourceIcon kind={kind} />,
});

const servedSources = SERVED_KINDS.map((kind) =>
  toSourceOption(kind, SOURCE_KIND_LABEL[kind])
);

const toSourceOptions = (data: { readonly items: readonly Source[] }) =>
  data.items.map((source) => toSourceOption(source.kind, source.name));

const toPersonOptions = (data: { readonly items: readonly Person[] }) =>
  data.items.map((person) => ({
    value: person.id,
    label: person.name,
    icon: <PersonAvatar person={person} size={16} />,
  }));

const toggled = <Value extends string>(
  values: readonly Value[] | undefined,
  value: Value
) => {
  const next = values?.includes(value)
    ? values.filter((item) => item !== value)
    : [...(values ?? []), value];
  return next.length > 0 ? next : undefined;
};

export function useLogFilters(): readonly ToolbarFilter[] {
  const { search, update } = useLogSearch();
  const { data: sources = servedSources } = useQuery({
    ...sourcesOptions(),
    enabled: showsSampleData,
    select: toSourceOptions,
  });
  const { data: people = [] } = useQuery({
    ...peopleOptions(),
    enabled: showsSampleData,
    select: toPersonOptions,
  });
  const sourceFilter: ToolbarFilter = {
    glyph: sourcesGlyph,
    label: "Source",
    searchLabel: "Filter sources",
    options: sources,
    values: search.sources ?? [],
    onToggle: (value) =>
      update((prev) => ({
        sources: toggled(prev.sources, value as SourceKind),
      })),
    onClear: () => update({ sources: undefined }),
  };
  const personFilter: ToolbarFilter = {
    glyph: peopleGlyph,
    label: "Person",
    searchLabel: "Filter people",
    options: people,
    values: search.people ?? [],
    onToggle: (value) =>
      update((prev) => ({ people: toggled(prev.people, value) })),
    onClear: () => update({ people: undefined }),
  };
  return showsSampleData ? [sourceFilter, personFilter] : [sourceFilter];
}
