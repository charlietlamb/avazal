import type { ReactNode } from "react";

export function MediaStage({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex size-full items-center justify-center [container-type:size]">
      {children}
    </div>
  );
}
