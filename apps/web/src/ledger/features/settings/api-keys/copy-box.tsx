import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { cn } from "@avazal/ui/lib/utils";

export function CopyBox({
  value,
  label,
  className,
}: {
  readonly className?: string;
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div
      className={cn(
        "flex h-8 w-75 shrink-0 items-center gap-2 rounded-md bg-alpha-4 pr-1 pl-3 shadow-[inset_0_0_0_0.5px_var(--color-border)]",
        className
      )}
    >
      <span className="grow basis-0 truncate font-mono text-ink-body text-xs/4">
        {value}
      </span>
      <CopyButton label={`Copy ${label}`} size="inline" value={value} />
    </div>
  );
}
