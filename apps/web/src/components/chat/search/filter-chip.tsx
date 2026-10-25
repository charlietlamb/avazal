import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, ReactNode } from "react";
import { chipLabel } from "@/chat/search-filters";
import { ChevronIcon, CloseIcon } from "@/components/mail/nav-icons";

export const CHIP =
  "flex h-7 shrink-0 items-center gap-1.5 rounded-control font-medium text-ink text-xs leading-4 ring-1 ring-edge ring-inset outline-none focus-visible:ring-2 focus-visible:ring-ring/30";

const CHIP_HOVER = "hover:bg-alpha-4 data-popup-open:bg-alpha-4";

export interface ChipTriggerProps {
  readonly children: ReactNode;
  readonly className: string;
}

export function FilterChip({
  label,
  onClear,
  trigger: Trigger,
  value,
}: {
  readonly label: string;
  readonly onClear: () => void;
  readonly trigger: ComponentType<ChipTriggerProps>;
  readonly value: string | null;
}) {
  if (value === null) {
    return (
      <Trigger className={cn(CHIP, CHIP_HOVER, "pr-2 pl-2.5")}>
        {label}
        <ChevronIcon className="text-ink-faint" />
      </Trigger>
    );
  }
  return (
    <span className={cn(CHIP, "bg-chip")}>
      <Trigger className="flex h-full max-w-60 items-center truncate rounded-l-control pl-2.5 outline-none focus-visible:bg-alpha-4">
        {chipLabel(label, value)}
      </Trigger>
      <button
        aria-label={`Clear ${label}`}
        className="flex h-full items-center rounded-r-control pr-2 pl-1 text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
        onClick={onClear}
        type="button"
      >
        <CloseIcon />
      </button>
    </span>
  );
}
