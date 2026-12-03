import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";

export function PickItem({
  checked,
  icon,
  label,
  onToggle,
}: {
  readonly checked: boolean;
  readonly icon?: ReactNode;
  readonly label: string;
  readonly onToggle: () => void;
}) {
  return (
    <DropdownMenuCheckboxItem
      checked={checked}
      closeOnClick={false}
      onCheckedChange={onToggle}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </DropdownMenuCheckboxItem>
  );
}
