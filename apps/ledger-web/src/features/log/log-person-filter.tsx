import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/api/contract/person";
import { PersonAvatar } from "@/components/person-avatar/person-avatar";
import { MultiFilterChip } from "@/components/toolbar/multi-filter-chip";
import { useLogSearch } from "@/features/log/use-log-search";
import { peopleOptions } from "@/queries/people-queries";

const toOptions = (data: { readonly items: readonly Person[] }) =>
  data.items.map((person) => ({
    value: person.id,
    label: person.name,
    icon: <PersonAvatar person={person} size={16} />,
  }));

export function LogPersonFilter() {
  const { search, update } = useLogSearch();
  const { data: options } = useSuspenseQuery({
    ...peopleOptions(),
    select: toOptions,
  });
  return (
    <MultiFilterChip
      emptyLabel="Anyone"
      label="Person"
      onCommit={(values) =>
        update({ people: values.length ? values : undefined })
      }
      options={options}
      searchLabel="Filter people"
      values={search.people ?? []}
    />
  );
}
