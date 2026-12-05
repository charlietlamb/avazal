import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SettingsItem({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex h-11 shrink-0 items-center gap-2.5", className)}
      {...props}
    />
  );
}
