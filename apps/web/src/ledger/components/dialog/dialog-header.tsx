import { DialogTitle } from "@avazal/ui/components/ui/dialog/dialog";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";

export function DialogHeader({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex h-7 shrink-0 items-center">
      <DialogTitle className="shrink grow basis-0 font-sans font-semibold text-ink text-title/5">
        {children}
      </DialogTitle>
      <BaseDialog.Close
        render={<IconButton aria-label="Close" glyph={closeGlyph} size={14} />}
      />
    </div>
  );
}
