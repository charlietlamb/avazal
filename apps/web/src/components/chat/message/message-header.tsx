import type { ReactNode } from "react";

export function MessageHeader({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="flex h-5 shrink-0 items-center gap-1.5"
      data-message-header=""
    >
      {children}
    </div>
  );
}
