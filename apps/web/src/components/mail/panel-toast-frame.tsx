import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const BEHIND =
  "group-data-[front=false]/toast:shadow-toast-edge group-data-[expanded=false]/toast:group-data-[front=false]/toast:*:opacity-0";

const COLLAPSED_SECOND =
  "group-data-[expanded=false]/toast:group-data-[index=1]/toast:max-w-[calc(100%-16px)] group-data-[expanded=false]/toast:group-data-[index=1]/toast:opacity-80";

const COLLAPSED_THIRD =
  "group-data-[expanded=false]/toast:group-data-[index=2]/toast:max-w-[calc(100%-32px)] group-data-[expanded=false]/toast:group-data-[index=2]/toast:opacity-50";

export function PanelToastFrame({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex h-9 w-120 max-w-full items-center gap-2.5 overflow-hidden rounded-md bg-raised pr-1.5 pl-3 shadow-toast transition-[max-width,opacity] *:transition-opacity has-[button]:pr-1",
        BEHIND,
        COLLAPSED_SECOND,
        COLLAPSED_THIRD
      )}
      data-design="toast"
    >
      {children}
    </div>
  );
}
