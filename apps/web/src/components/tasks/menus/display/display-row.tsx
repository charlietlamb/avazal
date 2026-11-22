import type { ReactNode } from "react";

export function DisplayRow({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex h-8 items-center gap-1.5 px-2">
      <span className="grow text-ink-muted text-label">{label}</span>
      {children}
    </div>
  );
}
