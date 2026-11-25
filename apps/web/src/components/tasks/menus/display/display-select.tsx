import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { SectionCaretGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { SELECT_PILL } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import type { ReactNode } from "react";

export function DisplaySelect({
  children,
  label,
  value,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly value: string;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${label}, ${value}`}
        className={SELECT_PILL}
      >
        {value}
        <SectionCaretGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-80 w-48 overflow-y-auto"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
