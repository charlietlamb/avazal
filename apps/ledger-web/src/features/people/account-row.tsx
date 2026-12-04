import type { ReactNode } from "react";

export function AccountRow({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center">
      <span className="w-24 shrink-0 text-ink-faint text-label/4.5">
        {label}
      </span>
      {children}
    </div>
  );
}
