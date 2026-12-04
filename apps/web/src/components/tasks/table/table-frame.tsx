import type { ReactNode } from "react";

export function TableFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="relative overflow-clip rounded-lg shadow-frame"
      data-design="todo-scroll"
    >
      {children}
    </div>
  );
}
