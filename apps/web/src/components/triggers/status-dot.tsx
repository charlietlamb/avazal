import { Dot } from "@avazal/ui/components/dot";
import { cn } from "@avazal/ui/lib/utils";
import type { StatusTone } from "@/triggers/trigger-runs";

export const TONE_FILL: Readonly<Record<StatusTone, string>> = {
  running: "bg-ink",
  failed: "bg-destructive",
  undelivered: "bg-destructive",
  skipped: "bg-ink-ghost",
  done: "bg-success",
  unconfirmed: "bg-attention",
  paused: "bg-attention",
  idle: "bg-ink-ghost",
};

const DOT: Readonly<Record<StatusTone, string>> = {
  ...TONE_FILL,
  running: "bg-ink ring-3 ring-ink/18",
  skipped: "inset-ring inset-ring-ink-secondary",
  idle: "inset-ring inset-ring-ink-secondary",
};

export function StatusDot({ tone }: { readonly tone: StatusTone }) {
  return (
    <Dot
      className={cn("size-1.5 rounded-full bg-transparent", DOT[tone])}
      data-tone={tone}
    />
  );
}
