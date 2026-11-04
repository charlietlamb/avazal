import type { ReactNode } from "react";

export function LightboxHeader({ children }: { readonly children: ReactNode }) {
  return (
    <header
      className="flex h-12 shrink-0 items-center gap-1.5 bg-panel pr-3 desktop:pl-21 pl-5 shadow-[inset_0_-1px_0_var(--color-border)]"
      data-lightbox-header=""
    >
      {children}
    </header>
  );
}
