import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

const FADE_MS = 100;

export const expiresAfter = (ttlMs: number): CSSProperties => ({
  animation: `fade-out ${FADE_MS}ms var(--ease-out) ${ttlMs - FADE_MS}ms forwards`,
});

export function AgentStatusPill({
  children,
  className,
  ttlMs,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly ttlMs?: number;
}) {
  return (
    <div
      className={cn(
        "flex h-7 min-w-0 max-w-80 items-center gap-1.5 rounded-md bg-chip pr-2.25 pl-1.25 text-ink-secondary",
        className
      )}
      style={ttlMs === undefined ? undefined : expiresAfter(ttlMs)}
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
