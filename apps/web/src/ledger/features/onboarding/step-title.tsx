import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import type { ReactNode } from "react";

export function StepTitle({ children }: { readonly children: ReactNode }) {
  return (
    <DialogFrame.Title className="px-8 pt-8 pb-6 text-heading tracking-tight">
      {children}
    </DialogFrame.Title>
  );
}
