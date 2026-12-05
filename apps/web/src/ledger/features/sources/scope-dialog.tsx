import { type ReactNode, Suspense } from "react";
import { Dialog } from "@/ledger/components/dialog/dialog";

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
    <Dialog onOpenChange={onOpenChange} open={open}>
      <Dialog.Popup className="w-130 gap-3 pb-4">
        <Dialog.Header>{title}</Dialog.Header>
        <Suspense fallback={<div className="h-93 shrink-0" />}>
          <div className="-mt-1.5 flex min-w-0 items-center gap-2">{meta}</div>
          {children}
        </Suspense>
      </Dialog.Popup>
    </Dialog>
  );
}
