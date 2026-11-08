import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export const AGENT_EXPIRES =
  "fade-out-0 fill-mode-forwards animate-out duration-200 motion-reduce:animate-none";

export function AgentStatusPill({
  children,
  className,
  fadesAfterMs,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly fadesAfterMs?: number;
}) {
  return (
    <div
      className={cn(
        "flex h-7 min-w-0 max-w-80 items-center gap-1.5 rounded-md bg-chip pr-2.25 pl-1.25 text-ink-secondary",
        fadesAfterMs !== undefined && AGENT_EXPIRES,
        className
      )}
      style={
        fadesAfterMs === undefined
          ? undefined
          : { animationDelay: `${fadesAfterMs}ms` }
      }
    >
      {children}
      <RingSpinner
        className="text-ink-muted motion-reduce:animate-none"
        size={12}
        strokeWidth={2}
      />
    </div>
  );
}
