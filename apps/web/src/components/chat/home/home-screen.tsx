import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function HomeScreen({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("flex min-h-0 min-w-0 flex-1 flex-col", className)}
      {...props}
    />
  );
}
