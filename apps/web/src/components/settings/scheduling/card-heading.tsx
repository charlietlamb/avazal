import { cn } from "@avazal/ui/lib/utils";

export function CardHeading({
  className,
  id,
  title,
  trailing,
}: {
  readonly className?: string;
  readonly id: string;
  readonly title: string;
  readonly trailing?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center justify-between gap-4 px-4",
        className
      )}
    >
      <h2 className="font-medium text-ink text-label leading-5" id={id}>
        {title}
      </h2>
      {trailing ? (
        <span className="text-ink-faint text-xs leading-4">{trailing}</span>
      ) : null}
    </div>
  );
}
