import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { ReactNode } from "react";

export function LightboxTitle({
  children,
  meta,
}: {
  readonly children: ReactNode;
  readonly meta: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <DialogPrimitive.Title className="truncate font-medium text-ink text-label">
        {children}
      </DialogPrimitive.Title>
      <span className="truncate text-ink-subtle text-xs">{meta}</span>
    </div>
  );
}
