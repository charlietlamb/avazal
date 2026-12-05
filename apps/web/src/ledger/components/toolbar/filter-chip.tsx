import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { pillClass } from "@avazal/ui/lib/pill";
import type { ReactNode } from "react";

export interface FilterOption<Value extends string> {
  readonly icon?: ReactNode;
  readonly label: string;
  readonly value: Value;
}

function FilterIcon({ icon }: { readonly icon?: ReactNode }) {
  return icon ? (
    <span aria-hidden="true" className="contents" data-slot="filter-icon">
      {icon}
    </span>
  ) : null;
}

export function FilterChip<Value extends string>({
  label,
  value,
  options,
  onValueChange,
  variant = "chip",
  className,
  children,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly label?: string;
  readonly value: Value;
  readonly options: readonly FilterOption<Value>[];
  readonly onValueChange: (value: Value) => void;
  readonly variant?: "chip" | "outline";
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={pillClass(
          {
            variant:
              variant === "outline" ? "filter-outlined" : "filter-filled",
          },
          className
        )}
      >
        {label}
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <FilterIcon icon={selected?.icon} />
          {selected?.label}
        </span>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="flex flex-col shadow-dropdown-choice"
        look="compact"
      >
        <DropdownMenuRadioGroup
          onValueChange={(next) => {
            const option = options.find((item) => item.value === next);
            if (option) {
              onValueChange(option.value);
            }
          }}
          value={value}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem
              className="data-checked:font-medium data-checked:text-ink"
              density="compact"
              key={option.value}
              value={option.value}
            >
              <FilterIcon icon={option.icon} />
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
