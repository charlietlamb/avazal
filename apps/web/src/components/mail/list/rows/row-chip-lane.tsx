import type { ReactNode } from "react";

export function RowChipLane({ children }: { readonly children?: ReactNode }) {
  return (
    <span className="flex w-26 shrink-0 justify-end">{children}</span>
  );
}
