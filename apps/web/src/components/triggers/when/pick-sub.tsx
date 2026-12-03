import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function PickSub({
  children,
  className,
  hint,
  icon,
  label,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly hint: string;
  readonly icon: ReactNode;
  readonly label: string;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {icon}
        <span className="flex-1 whitespace-nowrap">{label}</span>
        {hint === "" ? null : (
          <span className={cn(MENU_HINT, "min-w-0 max-w-30 shrink")}>
            {hint}
          </span>
        )}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={className}>
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
