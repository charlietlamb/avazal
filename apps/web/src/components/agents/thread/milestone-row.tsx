import type { ReactNode } from "react";

export function MilestoneRow({
  children,
  icon,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
}) {
  return (
    <p
      className="flex min-h-7 items-center gap-2.5 text-ink-body text-label [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-icon"
      data-milestone=""
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </p>
  );
}
