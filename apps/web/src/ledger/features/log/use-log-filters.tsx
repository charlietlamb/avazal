import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import type { Source, SourceKind } from "@/ledger/api/contract/source";
import {
  peopleGlyph,
  sourcesGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { MenuSourceIcon } from "@/ledger/components/source-icon/menu-source-icon";
import type { ToolbarFilter } from "@/ledger/components/toolbar/toolbar-filter";
import { useLogSearch } from "@/ledger/features/log/use-log-search";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const toSourceOptions = (data: { readonly items: readonly Source[] }) =>
  data.items.map((source) => ({
    value: source.kind,
    label: source.name,
    icon: <MenuSourceIcon kind={source.kind} />,
  }));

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
  const sources = useSuspenseQuery({
    ...sourcesOptions(),
    select: toSourceOptions,
  }).data;
  const people = useSuspenseQuery({
    ...peopleOptions(),
    select: toPersonOptions,
  }).data;
  return [
    {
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
    },
    {
      glyph: peopleGlyph,
      label: "Person",
      searchLabel: "Filter people",
      options: people,
      values: search.people ?? [],
      onToggle: (value) =>
        update((prev) => ({ people: toggled(prev.people, value) })),
      onClear: () => update({ people: undefined }),
    },
  ];
}
