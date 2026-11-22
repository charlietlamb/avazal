import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import type { useRender } from "@base-ui/react/use-render";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function ChipPill({
  chevron = false,
  children,
  className,
  lead,
  trail,
  ...props
}: useRender.ComponentProps<"span"> & {
  readonly chevron?: boolean;
  readonly lead?: ReactNode;
  readonly trail?: ReactNode;
}) {
  return (
    <Badge
      className={cn(
        "max-w-full gap-1 rounded-md pl-1.25 outline-none",
        chevron &&
          "cursor-pointer hover:bg-alpha-8 focus-visible:inset-ring-ink-muted data-popup-open:bg-alpha-8",
        className
      )}
      size="sm"
      variant="chip"
      {...props}
    >
      {lead}
      <span className="min-w-0 truncate">{children}</span>
      {chevron ? (
        <CaretDownIcon
          className="size-2 shrink-0 text-ink-faint"
          weight="bold"
        />
      ) : null}
      {trail}
    </Badge>
  );
}
