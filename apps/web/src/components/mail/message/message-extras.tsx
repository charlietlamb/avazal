import type { ReactNode } from "react";

export function MessageExtras({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-2 empty:hidden">
      {children}
    </div>
  );
}
