import { PILL, PILL_CARET, PILL_ON } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, ReactNode } from "react";
import { chipLabel } from "@/chat/search-filters";
import { ChevronIcon, CloseIcon } from "@/components/mail/nav-icons";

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
      <Trigger className={cn(PILL, PILL_CARET)}>
        {label}
        <ChevronIcon className="text-ink-faint" />
      </Trigger>
    );
  }
  return (
    <span className={cn(PILL, PILL_ON, "gap-0 px-0")}>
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
