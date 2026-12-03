import type { ReactNode } from "react";

export function HomeTabNote({ children }: { readonly children: ReactNode }) {
  return (
    <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
      {children}
    </span>
  );
}
