import type { ReactNode } from "react";

export function MessageHeader({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="flex h-5.5 shrink-0 items-center gap-2"
      data-message-header=""
    >
      {children}
    </div>
  );
}
