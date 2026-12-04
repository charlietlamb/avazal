import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@avazal/ui/components/ui/dialog/sheet";
import { useRouterState } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { listGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function MobileNav({ children }: { readonly children: ReactNode }) {
  const href = useRouterState({ select: (state) => state.location.href });
  const [openAt, setOpenAt] = useState<string | null>(null);
  return (
    <div className="flex h-11 shrink-0 items-center px-2 md:hidden">
      <IconButton
        aria-label="Open navigation"
        onClick={() => setOpenAt(href)}
        size="lg"
      >
        <Icon glyph={listGlyph} />
      </IconButton>
      <Sheet
        onOpenChange={(open) => setOpenAt(open ? href : null)}
        open={openAt === href}
      >
        <SheetContent
          className="w-64 bg-background p-0 font-display"
          side="left"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    </div>
  );
}
