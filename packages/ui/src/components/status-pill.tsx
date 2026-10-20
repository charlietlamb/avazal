import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export type StatusTone = "ok" | "busy" | "warning" | "error" | "neutral";

const DOT: Record<StatusTone, string> = {
  ok: "bg-success",
  busy: "animate-pulse bg-ink-faint motion-reduce:animate-none",
  warning: "bg-warning",
  error: "bg-destructive",
  neutral: "bg-ink-faint",
};

export function StatusPill({
  children,
  tone,
}: {
  readonly children: ReactNode;
  readonly tone: StatusTone;
}) {
  return (
    <span className="skeleton:skeleton-block inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border border-border bg-selected px-2 font-medium text-ink-secondary text-xs leading-4">
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])}
      />
      {children}
    </span>
  );
}
