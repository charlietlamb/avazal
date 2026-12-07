import type { ReactNode } from "react";

export function OAuthDetail({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex h-11 items-center gap-3 border-border-subtle border-b text-label">
      <dt className="w-24 shrink-0 text-ink-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 text-ink">{children}</dd>
    </div>
  );
}
