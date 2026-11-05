import type { ReactNode } from "react";

export function LabelMarkerSlot({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span className="flex h-5 w-3 shrink-0 items-center justify-center">
      {children}
    </span>
  );
}
