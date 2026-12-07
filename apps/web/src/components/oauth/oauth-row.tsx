import type { ReactNode } from "react";

export function OAuthRow({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex gap-4 border-border-subtle border-t py-4">
      <span className="w-18 shrink-0 font-medium text-ink-secondary text-label leading-5">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-ink text-sm leading-5">
        {children}
      </div>
    </div>
  );
}
