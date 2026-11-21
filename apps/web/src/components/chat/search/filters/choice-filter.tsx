import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { ChoiceItem } from "@/components/chat/search/filters/choice-item";
import { FilterChip } from "@/components/chat/search/filters/filter-chip";

export function ChoiceFilter<Value extends string>({
  empty,
  label,
  labels,
  onChange,
  options,
  shown,
  value,
}: {
  readonly shown?: string | null;
  readonly empty: string;
  readonly label: string;
  readonly labels: Readonly<Record<Value, string>>;
  readonly onChange: (value: Value | null) => void;
  readonly options: readonly Value[];
  readonly value: Value | null;
}) {
  return (
    <DropdownMenu>
      <FilterChip
        empty={empty}
        label={label}
        onClear={() => onChange(null)}
        trigger={DropdownMenuTrigger}
        value={shown ?? (value === null ? null : labels[value])}
      />
      <DropdownMenuContent className="w-50">
        {options.map((option) => (
          <ChoiceItem
            checked={option === value}
            key={option}
            label={labels[option]}
            onPick={() => onChange(option)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
