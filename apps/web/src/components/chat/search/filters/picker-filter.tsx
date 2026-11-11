import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { FilterChip } from "@/components/chat/search/filters/filter-chip";
import { CheckIcon } from "@/components/icons/app-icons";

const MAX_OPTIONS = 50;

export interface PickerOption<Id extends string> {
  readonly id: Id;
  readonly label: string;
  readonly leading: ReactNode;
  readonly note?: string;
}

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
  const [needle, setNeedle] = useState("");
  const picked = options.find((option) => option.id === value);
  const shown = options
    .filter((option) =>
      option.label.toLowerCase().includes(needle.trim().toLowerCase())
    )
    .slice(0, MAX_OPTIONS);
  const pick = (id: Id) => {
    onChange(id);
    setOpen(false);
    setNeedle("");
  };
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <FilterChip
        empty={empty}
        label={label}
        onClear={() => onChange(null)}
        trigger={PopoverTrigger}
        value={value === null ? null : `${label} ${picked?.label ?? "…"}`}
      />
      <PopoverContent align="start" className="flex w-60 flex-col p-1">
        <input
          aria-label={placeholder}
          autoFocus
          className="h-7.5 shrink-0 bg-transparent px-2 text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
          onChange={(event) => setNeedle(event.target.value)}
          onKeyDown={(event) => {
            const [first] = shown;
            if (event.key === "Enter" && first !== undefined) {
              pick(first.id);
            }
          }}
          placeholder={placeholder}
          value={needle}
        />
        <div className="my-1 h-px shrink-0 bg-border" />
        <div className="flex max-h-72 flex-col overflow-y-auto">
          {shown.length === 0 ? (
            <p className="flex h-7.5 items-center px-2 text-ink-subtle text-xs">
              No matches
            </p>
          ) : (
            shown.map((option) => (
              <button
                className={cn(
                  "flex h-7.5 w-full shrink-0 items-center gap-2 rounded-item px-2 text-left font-medium text-ink-secondary text-label leading-4 outline-none hover:bg-chip hover:text-ink focus-visible:bg-chip focus-visible:text-ink",
                  option.id === value && "bg-chip text-ink"
                )}
                key={option.id}
                onClick={() => pick(option.id)}
                type="button"
              >
                <span className="flex w-4 shrink-0 justify-center">
                  {option.leading}
                </span>
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.id === value ? (
                  <CheckIcon className="size-3.5 shrink-0 text-icon" />
                ) : null}
                {option.note === undefined || option.id === value ? null : (
                  <span className="shrink-0 font-normal text-2xs text-ink-subtle leading-3.5">
                    {option.note}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
