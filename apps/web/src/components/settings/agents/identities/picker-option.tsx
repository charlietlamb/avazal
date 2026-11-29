import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { CheckIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function PickerOption({
  disabled,
  hint,
  icon,
  label,
  onSelect,
  selected,
}: {
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly icon?: ReactNode;
  readonly label: string;
  readonly onSelect: () => void;
  readonly selected: boolean;
}) {
  return (
    <DropdownMenuItem
      className="h-auto py-1.5"
      disabled={disabled}
      onClick={onSelect}
    >
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{label}</span>
        {hint === undefined ? null : (
          <span className="truncate text-ink-faint text-xs">{hint}</span>
        )}
      </span>
      {selected ? <CheckIcon aria-hidden="true" weight="bold" /> : null}
    </DropdownMenuItem>
  );
}
