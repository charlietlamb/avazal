import { cn } from "@avazal/ui/lib/utils";

export function RingSpinner({
  className,
  size,
  strokeWidth,
}: {
  readonly className?: string;
  readonly size: number;
  readonly strokeWidth: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("shrink-0 animate-spin stroke-current", className)}
      fill="none"
      height={size}
      viewBox="0 0 16 16"
      width={size}
    >
      <circle
        className="stroke-line-strong"
        cx="8"
        cy="8"
        r="5.5"
        strokeWidth={strokeWidth}
      />
      <path
        d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5"
        strokeLinecap="round"
        strokeWidth={strokeWidth}
      />
    </svg>
  );
}
