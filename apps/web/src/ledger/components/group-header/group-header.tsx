import { cn } from "@avazal/ui/lib/utils";

export function GroupHeader({
  title,
  count,
  className,
}: {
  readonly title: string;
  readonly count?: number;
  readonly className?: string;
}) {
  return (
    <h2
      className={cn(
        "flex h-9 shrink-0 items-center gap-2 px-3 font-medium text-ink-muted text-xs/4",
        className
      )}
    >
      <span>{title}</span>
      {count === undefined ? null : (
        <span className="text-ink-subtle tabular-nums">{count}</span>
      )}
    </h2>
  );
}
