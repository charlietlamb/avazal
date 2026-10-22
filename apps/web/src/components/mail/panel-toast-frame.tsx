import type { ReactNode } from "react";

export function PanelToastFrame({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div
      className="flex h-9 w-120 max-w-full items-center gap-2.5 overflow-hidden rounded-md border-edge border-thin bg-raised pr-1 pl-3 shadow-floating *:transition-opacity group-data-[expanded=false]/toast:group-data-[front=false]/toast:*:opacity-0"
      data-design="toast"
    >
      {children}
    </div>
  );
}
