import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function SettingsList({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col divide-y divide-border rounded-[10px] border border-border bg-raised",
        className
      )}
    >
      {children}
    </div>
  );
}
