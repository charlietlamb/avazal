import { ChevronIcon } from "@avazal/ui/components/icons/menu-icons";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, ReactNode } from "react";
import { CloseIcon } from "@/components/icons/app-icons";

const TEXT_MENU_TRIGGER = `flex h-7 max-w-60 shrink-0 items-center gap-1 rounded-tile font-medium text-xs leading-4 outline-none ${FOCUS_RING}`;

const IDLE_TEXT = "text-ink-faint hover:text-ink-muted";

export interface ChipTriggerProps {
  readonly children: ReactNode;
  readonly className: string;
}

export function FilterChip({
  empty,
  label,
  onClear,
  trigger: Trigger,
  value,
}: {
  readonly empty: string;
  readonly label: string;
  readonly onClear: () => void;
  readonly trigger: ComponentType<ChipTriggerProps>;
  readonly value: string | null;
}) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <Trigger
        className={cn(
          TEXT_MENU_TRIGGER,
          value === null ? IDLE_TEXT : "text-ink"
        )}
      >
        <span className="truncate">{value ?? empty}</span>
        <ChevronIcon className="size-2.5 shrink-0 text-icon" />
      </Trigger>
      {value === null ? null : (
        <button
          aria-label={`Clear ${label}`}
          className="flex size-4 items-center justify-center rounded-tile text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
          onClick={onClear}
          type="button"
        >
          <CloseIcon />
        </button>
      )}
    </span>
  );
}
