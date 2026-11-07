import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import type { ReactNode } from "react";
import type { FilterOption } from "@/chat/directory/filter-option";
import { CheckIcon, ChevronIcon } from "@/components/icons/app-icons";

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
      <DropdownMenuContent className="max-h-80 w-56 overflow-y-auto">
        {options.map((option) => (
          <DropdownMenuItem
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
