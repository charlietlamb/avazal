import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { closeGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";

export function DialogHeader({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex h-7 shrink-0 items-center">
      <BaseDialog.Title className="shrink grow basis-0 font-semibold text-ink text-title/5">
        {children}
      </BaseDialog.Title>
      <BaseDialog.Close
        aria-label="Close"
        className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      >
        <Icon glyph={closeGlyph} size={14} />
      </BaseDialog.Close>
    </div>
  );
}
