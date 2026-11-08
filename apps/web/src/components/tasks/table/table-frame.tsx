import type { ReactNode } from "react";

/* The contained table's frame for states that have no table inside it. */
export function TableFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="relative inset-ring inset-ring-border overflow-clip rounded-lg"
      data-design="todo-scroll"
    >
      {children}
    </div>
  );
}
