import type { ReactNode } from "react";

export function TabActionSlot({ children }: { readonly children: ReactNode }) {
  return (
    <span className="relative flex h-4.5 min-w-4.5 shrink-0 items-center justify-center">
      {children}
    </span>
  );
}
