import type { ReactNode } from "react";

export function AppFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 overflow-clip bg-background py-2 pr-2 text-xs/4">
      {children}
    </div>
  );
}
