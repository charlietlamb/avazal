import { cn } from "@avazal/ui/lib/utils";

const RING_RADIUS = 5.25;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const SPINNER_SHARE = 0.28;

export function ProgressRing({
  className,
  progress,
}: {
  readonly className?: string;
  readonly progress: number | undefined;
}) {
  const share = progress ?? SPINNER_SHARE;
  return (
    <svg
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0 -rotate-90",
        progress === undefined && "motion-safe:animate-spin",
        className
      )}
      fill="none"
      viewBox="0 0 14 14"
    >
      <circle
        className="stroke-alpha-8"
        cx="7"
        cy="7"
        r={RING_RADIUS}
        strokeWidth="1.75"
      />
      <circle
        className="stroke-ink"
        cx="7"
        cy="7"
        r={RING_RADIUS}
        strokeDasharray={`${share * RING_LENGTH} ${RING_LENGTH}`}
        strokeLinecap="round"
        strokeWidth="1.75"
      />
    </svg>
  );
}
