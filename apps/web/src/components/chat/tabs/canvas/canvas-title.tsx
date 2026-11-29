import type { ReactNode } from "react";

export function CanvasTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h1 className="font-bold text-ink text-jumbo tracking-heading">
      {children}
    </h1>
  );
}
