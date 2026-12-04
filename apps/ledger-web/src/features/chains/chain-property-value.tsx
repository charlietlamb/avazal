import type { ReactNode } from "react";

export function ChainPropertyValue({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="text-ink text-label/4.5">{children}</div>;
}
