import type { ReactNode } from "react";

export function LightboxHeader({ children }: { readonly children: ReactNode }) {
  return (
    <header
      className="titlebar flex h-14 shrink-0 items-center gap-1 bg-media-scrim pr-3 desktop:pl-21 pl-4 text-media-ink"
      data-lightbox-header=""
    >
      {children}
    </header>
  );
}
