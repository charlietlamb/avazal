import type { ReactNode } from "react";

export function RowFaceSummary({ children }: { readonly children: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
      {children}
    </span>
  );
}
