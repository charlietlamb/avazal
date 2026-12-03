import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";

export function TaskMenuItem({
  children,
  icon,
  keys,
  onClick,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly keys?: string;
  readonly onClick: () => void;
}) {
  return (
    <DropdownMenuItem onClick={onClick}>
      <span className="flex w-3.5 justify-center text-icon">{icon}</span>
      {children}
      {keys === undefined ? null : (
        <DropdownMenuShortcut>{keys}</DropdownMenuShortcut>
      )}
    </DropdownMenuItem>
  );
}
