import type { ReactNode } from "react";

export function PaneRow({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex min-h-8 items-center gap-3 px-4 text-label">
      <dt className="w-24 shrink-0 text-ink-faint text-xs">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-1.5 text-ink-body">
        {children}
      </dd>
    </div>
  );
}
