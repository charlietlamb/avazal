import type { ReactNode } from "react";

export function ComposerFrameChipLabel({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <span className="min-w-0 truncate whitespace-nowrap">{children}</span>;
}
