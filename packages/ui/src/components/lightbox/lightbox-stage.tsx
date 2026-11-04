import type { ReactNode } from "react";

export function LightboxStage({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="relative flex min-h-0 flex-1 items-center justify-center px-16 py-14.25"
      data-lightbox-stage=""
    >
      {children}
    </div>
  );
}
