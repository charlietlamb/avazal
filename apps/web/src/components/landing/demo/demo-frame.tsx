import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode, Ref } from "react";

export function DemoFrame({
  children,
  className,
  ref,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly ref: Ref<HTMLDivElement>;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "dark landing-fade scheme-dark flex min-w-0 gap-1 overflow-hidden rounded-2xl border border-line-strong bg-background p-2 text-ink [--landing-step:3] motion-reduce:animate-none",
        className
      )}
      inert
      ref={ref}
    >
      {children}
    </div>
  );
}
