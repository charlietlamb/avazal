import { useSuspenseQuery } from "@tanstack/react-query";
import type { ChainState } from "@/ledger/api/contract/chain";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import {
  chevronDownGlyph,
  plusGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  FilterChip,
  type FilterOption,
} from "@/ledger/components/toolbar/filter-chip";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { CHAIN_STATES } from "@/ledger/features/chains/chains-search";
import { DEFAULT_RANGE } from "@/ledger/features/chains/filter-chains";
import { useChainsSearch } from "@/ledger/features/chains/use-chains-search";
import { peopleOptions } from "@/ledger/queries/people-queries";

const ANY = "any" as const;

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
] as const;

const STATE_OPTIONS: readonly FilterOption<ChainState | typeof ANY>[] = [
  { value: ANY, label: "Any" },
  ...CHAIN_STATES.map((state) => ({ value: state, label: STATE_LABEL[state] })),
];

export function ChainsToolbar() {
  const { data } = useSuspenseQuery(peopleOptions());
  const { search, update } = useChainsSearch();
  const personOptions = [
    { value: ANY, label: "Anyone" },
    ...data.items
      .filter((person) => person.team)
      .map((person) => ({ value: person.id, label: person.name })),
  ];
  return (
    <Toolbar>
      <SearchBox
        className="mr-1 w-65 rounded-md"
        onChange={(event) =>
          update({ q: event.target.value || undefined }, true)
        }
        placeholder="Search chains"
        value={search.q ?? ""}
      />
      <FilterChip
        className="rounded-md"
        label="State"
        onValueChange={(state) =>
          update({ state: state === ANY ? undefined : state })
        }
        options={STATE_OPTIONS}
        value={search.state ?? ANY}
      />
      <FilterChip
        className="rounded-md"
        label="Person"
        onValueChange={(person) =>
          update({ person: person === ANY ? undefined : person })
        }
        options={personOptions}
        value={search.person ?? ANY}
      />
      <Button className="rounded-md px-2 text-xs/4" variant="ghost">
        <Icon glyph={plusGlyph} size={12} />
        Filter
      </Button>
      <div className="grow basis-0" />
      <FilterChip
        className="rounded-md"
        onValueChange={(range) => update({ range })}
        options={RANGE_OPTIONS}
        value={search.range ?? DEFAULT_RANGE}
        variant="outline"
      >
        <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
      </FilterChip>
    </Toolbar>
  );
}
