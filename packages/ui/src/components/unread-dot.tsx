import { cn } from "@avazal/ui/lib/utils";

export function UnreadDot({
  className,
  ringed = false,
}: {
  readonly className?: string;
  readonly ringed?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "block shrink-0 rounded-full bg-brand",
        ringed ? "size-1.75 ring-2 ring-background" : "size-1.5",
        className
      )}
    />
  );
}
