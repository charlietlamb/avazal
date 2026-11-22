import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export const PANE_NOTE = "text-ink-muted text-xs leading-4.5";

export function PaneAction({
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      className={cn("gap-1 [&_svg:not([class*='size-'])]:size-3.5", className)}
      size="compact-sm"
      variant="quiet"
      {...props}
    />
  );
}

export function PaneSection({
  action,
  children,
  count,
  label,
}: {
  readonly action?: ReactNode;
  readonly children?: ReactNode;
  readonly count?: number | null;
  readonly label: string;
}) {
  return (
    <section
      aria-label={label}
      className={cn(
        "mx-5 flex shrink-0 flex-col border-subtle border-t",
        children ? "pb-3" : "pb-1"
      )}
      data-design="todo-pane-section"
    >
      <div className="flex h-10 items-center gap-2">
        <h3 className="font-medium text-ink-muted text-xs">{label}</h3>
        {count === null || count === undefined ? null : (
          <span className="text-2xs text-ink-muted tabular-nums">{count}</span>
        )}
        {action ? (
          <div className="-mr-2 ml-auto flex items-center gap-1">{action}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
