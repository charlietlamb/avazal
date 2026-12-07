import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { type ReactNode, Suspense } from "react";
import { ScopeDialogSkeleton } from "@/ledger/features/sources/scope-dialog-skeleton";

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
      <Suspense fallback={<ScopeDialogSkeleton />}>
        <div className="-mt-1.5 flex min-w-0 items-center gap-2">{meta}</div>
        {children}
      </Suspense>
    </DialogPanel>
  );
}
