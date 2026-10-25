import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { FilterOption } from "@/components/chat/directory/filter-option";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
} from "@/components/mail/floating-menu";
import { CheckIcon, ChevronIcon } from "@/components/mail/nav-icons";

const PILL =
  "flex h-7 shrink-0 items-center gap-1.5 rounded-control pr-2 pl-2.5 font-medium text-ink text-xs shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-alpha-4";

export function FilterMenu<Value extends string | null>({
  children,
  label,
  onChange,
  options,
  trigger,
  value,
}: {
  readonly children?: ReactNode;
  readonly label: string;
  readonly onChange: (value: Value) => void;
  readonly options: readonly FilterOption<Value>[];
  readonly trigger: string;
  readonly value: Value;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} className={trigger}>
        {children ??
          options.find((option) => option.value === value)?.label ??
          label}
        <ChevronIcon className="size-2.5 shrink-0 text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn("max-h-80 w-56 overflow-y-auto", FLOATING_MENU)}
      >
        {options.map((option) => (
          <DropdownMenuItem
            className={MENU_ITEM}
            key={option.value ?? ""}
            onClick={() => onChange(option.value)}
          >
            <span className="flex-1 truncate">{option.label}</span>
            <span className="flex w-3.5 justify-center">
              {option.value === value ? (
                <CheckIcon className={MENU_ICON} />
              ) : null}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FilterPill<Value extends string | null>(props: {
  readonly label: string;
  readonly onChange: (value: Value) => void;
  readonly options: readonly FilterOption<Value>[];
  readonly value: Value;
}) {
  return <FilterMenu {...props} trigger={PILL} />;
}

export function TogglePill({
  label,
  on,
  onChange,
}: {
  readonly label: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}) {
  return (
    <button
      aria-pressed={on}
      className={cn(PILL, "px-2.5", on && "bg-alpha-4")}
      onClick={() => onChange(!on)}
      type="button"
    >
      {on ? (
        <CheckIcon className="size-2.75 shrink-0 text-ink-secondary" />
      ) : null}
      {label}
    </button>
  );
}

export function SortMenu<Value extends string>({
  onChange,
  options,
  value,
}: {
  readonly onChange: (value: Value) => void;
  readonly options: readonly FilterOption<Value>[];
  readonly value: Value;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs">
      <span className="text-ink-muted">Sort</span>
      <FilterMenu
        label="Sort"
        onChange={onChange}
        options={options}
        trigger="flex items-center gap-1.5 rounded-tile font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        value={value}
      />
    </span>
  );
}
