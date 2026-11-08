import { LogoMark } from "@avazal/ui/components/brand/logo-mark";
import { MARK_VIEWBOX } from "@avazal/ui/lib/theme/brand";
import type * as React from "react";
import { cn } from "../../lib/utils";

export function Logo({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      className={cn("size-6", className)}
      fill="currentColor"
      role="img"
      viewBox={MARK_VIEWBOX}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <title>Avazal</title>
      <LogoMark />
    </svg>
  );
}
