import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useState } from "react";
import { FilterChip } from "@/components/chat/search/filters/filter-chip";
import {
  PickerList,
  type PickerOption,
} from "@/components/pickers/picker-list";

export function PickerFilter<Id extends string>({
  empty,
  label,
  onChange,
  options,
  placeholder,
  value,
}: {
  readonly empty: string;
  readonly label: string;
  readonly onChange: (id: Id | null) => void;
  readonly options: readonly PickerOption<Id>[];
  readonly placeholder: string;
  readonly value: Id | null;
}) {
  const [open, setOpen] = useState(false);
  const picked = options.find((option) => option.id === value);
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <FilterChip
        empty={empty}
        label={label}
        onClear={() => onChange(null)}
        trigger={PopoverTrigger}
        value={value === null ? null : `${label} ${picked?.label ?? "…"}`}
      />
      <PopoverContent
        align="start"
        className="flex w-60 flex-col overflow-hidden p-1"
      >
        <PickerList
          onPick={(id) => {
            onChange(id);
            setOpen(false);
          }}
          options={options}
          picked={value === null ? [] : [value]}
          placeholder={placeholder}
        />
      </PopoverContent>
    </Popover>
  );
}
