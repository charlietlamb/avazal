import type { ReactNode } from "react";

export function SharedMarkTile({ children }: { readonly children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex size-7 items-center justify-center rounded-[7px] bg-chip text-ink-muted [&_svg]:size-3.5"
    >
      {children}
    </span>
  );
}
