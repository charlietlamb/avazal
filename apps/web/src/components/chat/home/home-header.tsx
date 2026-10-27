import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function HomeHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex h-8 shrink-0 items-center gap-0.5 border-border border-b pr-3 pl-6",
        className
      )}
      {...props}
    />
  );
}

export function HomeTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h2 className="shrink-0 font-medium text-ink text-xs leading-4">
      {children}
    </h2>
  );
}
