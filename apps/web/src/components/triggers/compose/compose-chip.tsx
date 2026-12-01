import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";

export function ComposeChip({
  children,
  className,
  empty,
  icon,
  pinned,
  ...props
}: ComponentProps<"button"> & {
  readonly empty: boolean;
  readonly icon: ReactNode;
  readonly pinned: boolean;
}) {
  return (
    <button
      className={cn(
        "flex h-6 min-w-0 shrink items-center gap-1.5 rounded-pill px-1.5 text-label leading-4.5 outline-none transition-colors hover:bg-alpha-4 aria-expanded:bg-alpha-8 data-popup-open:bg-alpha-8 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-icon",
        FOCUS_RING,
        empty
          ? "inset-ring inset-ring-line-strong pr-1.75 text-ink-faint"
          : "text-ink-secondary",
        pinned && "bg-chip text-ink",
        className
      )}
      data-design="compose-chip"
      data-pinned={pinned ? "" : undefined}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    >
      {icon}
      <span className="min-w-0 truncate">{children}</span>
      {empty ? null : (
        <CaretDownIcon className="size-3! text-icon" weight="bold" />
      )}
    </button>
  );
}
