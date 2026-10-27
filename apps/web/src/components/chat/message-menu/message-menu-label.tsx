import type { ReactNode } from "react";

export function MessageMenuLabel({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <span className="flex-1">{children}</span>;
}
