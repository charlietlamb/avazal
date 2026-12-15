import type { ReactNode } from "react";

export function LandingCopy({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex max-w-140 flex-col gap-4 text-body text-muted-foreground">
      {children}
    </div>
  );
}
