import { cn } from "@avazal/ui/lib/utils";
import type { PresenceDot as Dot } from "@/chat/realtime-model";

const DOT: Record<Dot, string> = {
  live: "bg-success",
  approximate: "bg-panel ring-1 ring-success ring-inset",
  away: "bg-panel ring-1 ring-ink-ghost ring-inset",
};

export function PresenceDot({
  className,
  dot,
}: {
  readonly className?: string;
  readonly dot: Dot;
}) {
  return <span className={cn("shrink-0 rounded-tile", DOT[dot], className)} />;
}
