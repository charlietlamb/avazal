import { Label } from "@avazal/ui/components/ui/label";
import type { ReactNode } from "react";

export function LabelledRow({
  children,
  hint,
  label,
}: {
  readonly children: ReactNode;
  readonly hint?: string;
  readonly label: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
      {hint === undefined ? null : (
        <p className="text-ink-faint text-xs">{hint}</p>
      )}
    </div>
  );
}
