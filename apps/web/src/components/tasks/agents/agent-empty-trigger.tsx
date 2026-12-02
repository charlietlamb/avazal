import { CaretDownIcon, UserPlusIcon } from "@phosphor-icons/react";

export function AgentEmptyTrigger() {
  return (
    <span className="relative flex h-6 min-w-0 flex-1 items-center text-ink-muted text-xs">
      <span
        aria-hidden
        className="group-focus-within/row:invisible group-hover/row:invisible group-data-popup-open/agent:invisible"
      >
        —
      </span>
      <span className="invisible absolute inset-y-0 left-0 flex max-w-full items-center gap-1.5 font-medium group-focus-within/row:visible group-hover/row:visible group-data-popup-open/agent:visible">
        <UserPlusIcon aria-hidden className="size-3.25 shrink-0" />
        <span className="truncate">Assign agent</span>
        <CaretDownIcon aria-hidden className="size-3 shrink-0 text-ink-faint" />
      </span>
    </span>
  );
}
