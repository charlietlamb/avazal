import type { ReactNode } from "react";

export function AudioPlayerLine({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-4 min-w-0 items-baseline gap-1.5">{children}</div>
  );
}
