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
    <div className="flex gap-4">
      <span className="w-24 shrink-0 pt-2 font-medium text-ink-secondary text-xs">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {children}
        {hint === undefined ? null : (
          <p className="text-ink-faint text-xs">{hint}</p>
        )}
      </div>
    </div>
  );
}
