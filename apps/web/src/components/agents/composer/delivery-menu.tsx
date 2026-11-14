import type { Delivery } from "@avazal/schema/agents/runs/harness";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { DELIVERY_LABEL } from "@/agents/run-format";

export function DeliveryMenu({
  onChange,
  options,
  value,
}: {
  readonly onChange: (delivery: Delivery) => void;
  readonly options: readonly Delivery[];
  readonly value: Delivery;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Delivery"
        className={cn(
          "flex h-6 items-center gap-1 rounded-sm px-1.5 text-ink-muted text-xs outline-none hover:text-ink data-popup-open:text-ink",
          FOCUS_RING
        )}
      >
        {DELIVERY_LABEL[value].name}
        <CaretDownIcon aria-hidden="true" className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56" side="top">
        {options.map((option) => (
          <DropdownMenuItem key={option} onClick={() => onChange(option)}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{DELIVERY_LABEL[option].name}</span>
              <span className="text-ink-faint text-xs">
                {DELIVERY_LABEL[option].note}
              </span>
            </span>
            {option === value ? <CheckIcon className="size-3" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
