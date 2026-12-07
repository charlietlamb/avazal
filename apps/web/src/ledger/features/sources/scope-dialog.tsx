import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { type ReactNode, Suspense } from "react";

export function ScopeDialog({
  open,
  onOpenChange,
  title,
  meta,
  children,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly meta: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <DialogPanel
      onClose={() => onOpenChange(false)}
      open={open}
      title={title}
      width="picker"
    >
      <Suspense fallback={<div className="h-93 shrink-0" />}>
        <div className="-mt-1.5 flex min-w-0 items-center gap-2">{meta}</div>
        {children}
      </Suspense>
    </DialogPanel>
  );
}
