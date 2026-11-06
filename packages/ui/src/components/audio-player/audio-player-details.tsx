import type { ReactNode } from "react";

export function AudioPlayerDetails({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>;
}
