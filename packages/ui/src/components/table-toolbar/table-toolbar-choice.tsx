import { CheckIcon, ChevronIcon } from "@avazal/ui/components/icons/menu-icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import type { ReactNode, Ref } from "react";

export function TableToolbarChoice<Value extends string | null>({
  children,
  className,
  label,
  onChange,
  options,
  ref,
  value,
}: {
  readonly children?: ReactNode;
  readonly className: string;
  readonly label: string;
  readonly onChange: (value: Value) => void;
  readonly options: readonly {
    readonly label: string;
    readonly value: Value;
  }[];
  readonly ref?: Ref<HTMLButtonElement>;
  readonly value: Value;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} className={className} ref={ref}>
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
