import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode, TransitionEvent } from "react";

export function Leaving({
  children,
  className,
  leaving,
  onLeft,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly leaving: boolean;
  readonly onLeft: () => void;
}) {
  const settle = (event: TransitionEvent<HTMLDivElement>) => {
    if (leaving && event.target === event.currentTarget) {
      onLeft();
    }
  };
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 transition-[grid-template-rows,opacity] duration-reveal ease-out motion-reduce:transition-opacity",
        leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
        className
      )}
      inert={leaving}
      onTransitionEnd={settle}
    >
      <div className={cn("min-h-0 min-w-0", leaving && "overflow-hidden")}>
        {children}
      </div>
    </div>
  );
}
