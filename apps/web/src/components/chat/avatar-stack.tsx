import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const STACK = {
  sm: "*:size-5 *:rounded-item *:ring-2 *:ring-panel *:not-first:-ml-1",
  lg: "*:size-14 *:rounded-panel *:ring-3 *:ring-panel *:not-first:-ml-2.5",
} as const;

export type AvatarStackSize = keyof typeof STACK;

export function AvatarStack({
  children,
  className,
  size = "sm",
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly size?: AvatarStackSize;
}) {
  return (
    <span className={cn("flex shrink-0 items-center", STACK[size], className)}>
      {children}
    </span>
  );
}
