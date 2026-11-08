import { SheetTitle } from "@avazal/ui/components/ui/dialog/sheet";
import type { ReactNode } from "react";

export function SidePanelTitle({ children }: { readonly children: ReactNode }) {
  return (
    <SheetTitle className="font-medium text-ink text-label leading-4">
      {children}
    </SheetTitle>
  );
}
