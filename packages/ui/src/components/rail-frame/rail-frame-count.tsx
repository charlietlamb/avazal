import { Badge } from "@avazal/ui/components/badge/badge";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function RailFrameCount({ children }: { readonly children: ReactNode }) {
  return (
    <Badge
      className={cn(
        "absolute -top-0.5 -right-0.5 starting:scale-90 ring-2 ring-background",
        ENTER_MOTION
      )}
      variant="rail-count"
    >
      {children}
    </Badge>
  );
}
