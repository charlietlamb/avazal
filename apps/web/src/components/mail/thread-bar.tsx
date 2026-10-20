import type { ReactNode } from "react";

export function ThreadBar({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 rounded-lg bg-raised py-2 pr-2.5 pl-4 shadow-card">
      {children}
    </div>
  );
}
