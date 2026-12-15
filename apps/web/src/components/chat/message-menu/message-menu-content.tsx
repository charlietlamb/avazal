import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ComponentProps } from "react";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";

export function MessageMenuContent({
  align,
  children,
}: Pick<ComponentProps<typeof DropdownMenuContent>, "align" | "children">) {
  return (
    <DropdownMenuContent
      align={align}
      className="w-65 p-1"
      onKeyDown={runMenuShortcut}
    >
      {children}
    </DropdownMenuContent>
  );
}
