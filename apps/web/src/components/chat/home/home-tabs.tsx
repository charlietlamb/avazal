import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function HomeTabs({
  children,
  className,
  label,
  size = "md",
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly size?: "sm" | "md";
}) {
  return (
    <Tabs
      aria-label={label}
      className={cn("flex-1 self-stretch", className)}
      size={size}
      variant="underline"
    >
      {children}
    </Tabs>
  );
}
