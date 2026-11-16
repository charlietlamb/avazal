import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { ReactNode } from "react";

export function LightboxTitle({
  children,
  leading = null,
  meta,
}: {
  readonly children: ReactNode;
  readonly leading?: ReactNode;
  readonly meta: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {leading}
      <div className="flex min-w-0 flex-col">
        <DialogPrimitive.Title className="truncate font-semibold text-label text-media-ink">
          {children}
        </DialogPrimitive.Title>
        <span className="truncate text-media-ink/60 text-xs">{meta}</span>
      </div>
    </div>
  );
}
