import { useSuspenseQuery } from "@tanstack/react-query";
import type { ChainState } from "@/ledger/api/contract/chain";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { useSearchBox } from "@/ledger/components/controls/use-search-box";
import { chevronDownGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import {
  FilterChip,
  type FilterOption,
} from "@/ledger/components/toolbar/filter-chip";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { CHAIN_STATES } from "@/ledger/features/chains/chains-search";
import { useChainsSearch } from "@/ledger/features/chains/use-chains-search";
import { DEFAULT_RANGE } from "@/ledger/features/log/log-range";
import { membersOptions } from "@/ledger/queries/settings-queries";

const ANY = "any" as const;

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
] as const;

const STATE_OPTIONS: readonly FilterOption<ChainState | typeof ANY>[] = [
  { value: ANY, label: "Any" },
  ...CHAIN_STATES.map((state) => ({
    value: state,
    label: STATE_LABEL[state],
    icon: <ChainStateIcon state={state} />,
  })),
];

export function ChainsToolbar() {
  const { data } = useSuspenseQuery(membersOptions());
  const { search, update } = useChainsSearch();
  const box = useSearchBox(search.q, (q) => update({ q }, true));
  const personOptions = [
    { value: ANY, label: "Anyone" },
    ...data.items.map((member) => ({
      value: member.personId,
      label: member.name,
      icon: (
        <PersonAvatar
          person={{
            id: member.personId,
            name: member.name,
            ...(member.image ? { image: member.image } : {}),
          }}
          size={16}
        />
      ),
    })),
  ];
  return (
    <Toolbar>
      <SearchBox
        className="mr-1 w-65 rounded-md"
        onChange={(event) => box.onChange(event.target.value)}
        placeholder="Search chains"
        value={box.value}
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
