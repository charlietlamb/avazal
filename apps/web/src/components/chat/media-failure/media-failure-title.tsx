import type { ReactNode } from "react";

export function MediaFailureTitle({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span className="font-medium text-ink-body text-label leading-5">
      {children}
    </span>
  );
}
