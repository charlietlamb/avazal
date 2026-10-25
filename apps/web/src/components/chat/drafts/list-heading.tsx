import type { ReactNode } from "react";

export function ListHeading({ children }: { readonly children: ReactNode }) {
  return (
    <h3 className="flex h-7.5 shrink-0 items-center px-4.5 font-medium text-ink-subtle text-xs">
      {children}
    </h3>
  );
}
