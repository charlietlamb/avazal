import { SheetDescription } from "@avazal/ui/components/ui/dialog/sheet";
import type { ReactNode } from "react";

export function SidePanelDescription({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <SheetDescription className="sr-only">{children}</SheetDescription>;
}
