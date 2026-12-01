import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { CANVAS_ACTIONS } from "@/documents/document/document-header-actions";

export function CanvasMenu({ children }: { readonly children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton aria-label={CANVAS_ACTIONS.more.label} look="header" />
        }
      >
        <CANVAS_ACTIONS.more.icon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
