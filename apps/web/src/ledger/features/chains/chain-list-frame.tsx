import type { ReactNode } from "react";

export function ChainListFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="flex min-h-0 grow basis-0 flex-col overflow-y-auto overscroll-y-contain px-(--panel-inset) pt-1 [scrollbar-gutter:stable]"
      data-chain-scroll
    >
      {children}
    </div>
  );
}
