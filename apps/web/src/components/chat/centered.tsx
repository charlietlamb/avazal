import type { ReactNode } from "react";

export function Centered({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto p-6 pt-12">
      {children}
    </div>
  );
}
