import type { ReactNode } from "react";

export const SEARCH_CARD_ROW =
  "flex shrink-0 items-center gap-2.5 border-border border-b px-3 py-2.5 outline-none last:border-b-0 hover:bg-alpha-4 focus-visible:bg-alpha-4";

export function SearchCard({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border">
      {children}
    </div>
  );
}
