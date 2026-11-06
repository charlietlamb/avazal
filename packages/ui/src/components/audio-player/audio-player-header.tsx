import type { ReactNode } from "react";

export function AudioPlayerHeader({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex min-w-0 items-center gap-2.5">{children}</div>;
}
